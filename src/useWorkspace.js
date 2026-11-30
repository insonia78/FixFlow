import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { api } from './api.js';

const errorText = (error) => error?.message || String(error);

export function useWorkspace() {
  const [session, updateSession] = useState(null);
  const [loading, setLoading] = useState(true);
  const [connectionError, setConnectionError] = useState('');
  const [recovery, setRecovery] = useState(false);
  const [memberships, setMemberships] = useState([]);
  const [workspaceId, setWorkspaceId] = useState('');
  const [data, setData] = useState({
    equipment: [],
    reports: [],
    work_orders: [],
    parts: [],
    members: [],
    attachments: []
  });
  const [page, setPage] = useState('Overview');
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState('');
  const [qr, setQr] = useState('');
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);
  const [live, setLive] = useState(false);

  function setSession(next) {
    updateSession(next);
    if (!next) {
      setMemberships([]);
      setWorkspaceId('');
      setSelected(null);
      setData({ equipment: [], reports: [], work_orders: [], parts: [], members: [], attachments: [] });
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.hash.slice(1));
    const accessToken = params.get('access_token');
    const refreshToken = params.get('refresh_token');
    const recoveryLink = params.get('type') === 'recovery';
    const loadSession = accessToken && refreshToken ? api.callback(accessToken, refreshToken) : api.session();
    if (accessToken || refreshToken) history.replaceState(null, '', window.location.pathname + window.location.search);
    loadSession
      .then((next) => {
        setSession(next);
        if (next && recoveryLink) setRecovery(true);
      })
      .catch((error) => setConnectionError(errorText(error)))
      .finally(() => setLoading(false));
    if ('serviceWorker' in navigator && import.meta.env.PROD)
      navigator.serviceWorker
        .register('/sw.js')
        .catch((error) => console.error('Service worker registration failed:', error));
  }, []);

  async function loadMemberships() {
    const rows = await api.memberships();
    setMemberships(rows);
    setWorkspaceId((current) =>
      rows.some((row) => row.workspace_id === current) ? current : rows[0]?.workspace_id || ''
    );
  }
  useEffect(() => {
    if (session) loadMemberships().catch((error) => setMessage(errorText(error)));
  }, [session?.user?.id]);

  async function refresh() {
    if (!workspaceId) return;
    setData(await api.workspaceData(workspaceId));
  }
  useEffect(() => {
    if (!workspaceId) return;
    setLive(false);
    setData({ equipment: [], reports: [], work_orders: [], parts: [], members: [], attachments: [] });
    refresh().catch((error) => setMessage(errorText(error)));
    let events;
    let stopped = false;
    function connect() {
      events = api.events(workspaceId);
      events.addEventListener('ready', () => {
        setLive(true);
        refresh().catch((error) => setMessage(errorText(error)));
      });
      events.addEventListener('change', (event) => {
        refresh().catch((error) => setMessage(errorText(error)));
        if (JSON.parse(event.data).table === 'members')
          loadMemberships().catch((error) => setMessage(errorText(error)));
      });
      events.addEventListener('reconnect', () => {
        events.close();
        setLive(false);
        if (!stopped) connect();
      });
      events.onerror = () => {
        setLive(false);
        setMessage('Live updates unavailable. Reconnecting…');
      };
    }
    connect();
    return () => {
      stopped = true;
      events.close();
    };
  }, [workspaceId]);
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('equipment');
    if (!id || !session || !memberships.length || deepLinkHandled) return;
    setDeepLinkHandled(true);
    api
      .equipment(id)
      .then((item) => {
        if (!item) setMessage('Equipment not found or you do not have access to it.');
        else {
          setWorkspaceId(item.workspace_id);
          setSelected(item);
          setPage('Equipment');
        }
      })
      .catch((error) => setMessage(errorText(error)));
  }, [session, memberships, deepLinkHandled]);
  useEffect(() => {
    if (!selected) return;
    const updated = data.equipment.find((item) => item.id === selected.id);
    if (updated && updated !== selected) setSelected(updated);
  }, [data.equipment]);
  useEffect(() => {
    if (!selected) {
      setQr('');
      return;
    }
    const link = new URL(window.location.origin + window.location.pathname);
    link.searchParams.set('equipment', selected.id);
    QRCode.toDataURL(link.toString(), { width: 240, margin: 2 })
      .then(setQr)
      .catch((error) => setMessage(errorText(error)));
  }, [selected?.id]);

  return {
    session,
    setSession,
    loading,
    connectionError,
    recovery,
    setRecovery,
    memberships,
    workspaceId,
    setWorkspaceId,
    data,
    page,
    setPage,
    selected,
    setSelected,
    message,
    setMessage,
    qr,
    live,
    loadMemberships,
    refresh
  };
}
