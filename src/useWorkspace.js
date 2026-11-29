import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { supabase } from './supabase.js';

const errorText = error => error?.message || String(error);

export function useWorkspace() {
  const [session, setSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [recovery, setRecovery] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [data, setData] = useState({ equipment: [], reports: [], work_orders: [], parts: [], members: [], attachments: [] });
  const [page, setPage] = useState('Overview');
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');
  const [qr, setQr] = useState('');
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);
  const [live, setLive] = useState(false);

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({ data, error }) => { if (error) setMessage(error.message); setSession(data.session); setLoading(false); });
    const { data: subscription } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === 'PASSWORD_RECOVERY') setRecovery(true);
      if (!next) { setMemberships([]); setWorkspaceId(''); setSelected(null); }
    });
    if ('serviceWorker' in navigator && import.meta.env.PROD) navigator.serviceWorker.register('/sw.js').catch(error => console.error('Service worker registration failed:', error));
    return () => subscription.subscription.unsubscribe();
  }, []);

  async function loadMemberships() {
    const { data: rows, error } = await supabase.from('members').select('workspace_id, role, workspaces(id,name)').eq('user_id', session.user.id);
    if (error) throw error;
    setMemberships(rows);
    setWorkspaceId(current => rows.some(row => row.workspace_id === current) ? current : rows[0]?.workspace_id || '');
  }
  useEffect(() => { if (session) loadMemberships().catch(error => setMessage(errorText(error))); }, [session?.user?.id]);

  async function refresh() {
    if (!workspaceId) return;
    const names = ['equipment', 'reports', 'work_orders', 'parts', 'members', 'attachments'];
    const results = await Promise.all(names.map(name => supabase.from(name).select('*').eq('workspace_id', workspaceId)));
    const failure = results.find(result => result.error);
    if (failure) throw failure.error;
    setData(Object.fromEntries(names.map((name, index) => [name, results[index].data])));
  }
  useEffect(() => {
    if (!workspaceId) return;
    setLive(false);
    setData({ equipment: [], reports: [], work_orders: [], parts: [], members: [], attachments: [] });
    refresh().catch(error => setMessage(errorText(error)));
    const channel = supabase.channel(`workspace-${workspaceId}`);
    for (const table of ['equipment', 'reports', 'work_orders', 'parts', 'members', 'attachments']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table, filter: `workspace_id=eq.${workspaceId}` }, () => {
        refresh().catch(error => setMessage(errorText(error)));
        if (table === 'members') loadMemberships().catch(error => setMessage(errorText(error)));
      });
    }
    channel.subscribe((status, error) => {
      setLive(status === 'SUBSCRIBED');
      if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') setMessage(`Live updates unavailable: ${errorText(error || status)}`);
    });
    return () => { supabase.removeChannel(channel); };
  }, [workspaceId]);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('equipment');
    if (!id || !session || !memberships.length || deepLinkHandled) return;
    setDeepLinkHandled(true);
    supabase.from('equipment').select('*').eq('id', id).maybeSingle().then(({ data: item, error }) => {
      if (error) setMessage(errorText(error));
      else if (!item) setMessage('Equipment not found or you do not have access to it.');
      else { setWorkspaceId(item.workspace_id); setSelected(item); setPage('Equipment'); }
    });
  }, [session, memberships, deepLinkHandled]);
  useEffect(() => {
    if (!selected) return;
    const updated = data.equipment.find(item => item.id === selected.id);
    if (updated && updated !== selected) setSelected(updated);
  }, [data.equipment]);
  useEffect(() => {
    if (!selected) { setQr(''); return; }
    const link = new URL(window.location.origin + window.location.pathname);
    link.searchParams.set('equipment', selected.id);
    QRCode.toDataURL(link.toString(), { width: 240, margin: 2 }).then(setQr).catch(error => setMessage(errorText(error)));
  }, [selected?.id]);

  return {
    session, setSession, loading, recovery, setRecovery, memberships,
    workspaceId, setWorkspaceId, data, page, setPage, selected, setSelected,
    message, setMessage, qr, live, loadMemberships, refresh
  };
}
