import React, { useMemo, useState } from 'react';
import { api } from './api.js';
import { useWorkspace } from './useWorkspace.js';
import {
  Activity,
  ArrowDownRight,
  ArrowRight,
  Bell,
  Box,
  CheckCircle2,
  ChevronDown,
  ClipboardList,
  Clock3,
  FileText,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  QrCode,
  Search,
  Settings2,
  ShieldCheck,
  Wrench,
  X
} from 'lucide-react';
import { formatDate, operationalPercent } from './utils.js';
import { Brand, Field, Modal } from './ui.jsx';
import Auth from './Auth.jsx';
import { validateNewPassword } from './password.js';
import { validateAttachment } from '../shared/attachments.js';

const statuses = ['Operational', 'Needs Inspection', 'Under Maintenance', 'Out of Service', 'Retired'];
const priorities = ['Low', 'Medium', 'High', 'Critical'];
const orderStatuses = ['Open', 'In Progress', 'On Hold', 'Completed'];
const manager = (role) => ['Owner', 'Manager'].includes(role);
const canReport = (role) => ['Owner', 'Manager', 'Technician', 'Reporter'].includes(role);
const badgeClass = (value) =>
  ({
    Operational: 'green',
    Completed: 'green',
    Open: 'blue',
    'In Progress': 'amber',
    'Needs Inspection': 'amber',
    'Under Maintenance': 'blue',
    'Out of Service': 'red',
    Critical: 'red',
    High: 'amber',
    Medium: 'blue',
    Low: 'gray',
    'On Hold': 'gray',
    Retired: 'gray'
  })[value] || 'gray';
const Badge = ({ value }) => (
  <span className={`badge ${badgeClass(value)}`}>
    <span className="badge-dot" />
    {value}
  </span>
);
const errorText = (error) => error?.message || String(error);

export default function App() {
  const {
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
  } = useWorkspace();
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('All statuses');
  const [sort, setSort] = useState('Newest');
  const [busy, setBusy] = useState(false);
  const [mobileNav, setMobileNav] = useState(false);

  const workspace = memberships.find((item) => item.workspace_id === workspaceId);
  const role = workspace?.role;
  const equipmentById = (id) => data.equipment.find((item) => item.id === id);
  const memberById = (id) => data.members.find((item) => item.user_id === id)?.email || 'Unassigned';
  const visibleEquipment = useMemo(
    () =>
      data.equipment
        .filter(
          (item) =>
            `${item.name} ${item.asset_id} ${item.category} ${item.location} ${item.serial_number}`
              .toLowerCase()
              .includes(search.toLowerCase()) &&
            (filter === 'All statuses' || item.status === filter)
        )
        .sort((a, b) =>
          sort === 'Name A–Z'
            ? a.name.localeCompare(b.name)
            : sort === 'Asset ID'
              ? a.asset_id.localeCompare(b.asset_id)
              : b.created_at.localeCompare(a.created_at)
        ),
    [data.equipment, search, filter, sort]
  );
  const openOrders = data.work_orders.filter((item) => item.status !== 'Completed');
  const unconverted = data.reports.filter((report) => !data.work_orders.some((order) => order.report_id === report.id));

  async function action(fn, success, close = true) {
    setBusy(true);
    setMessage('');
    try {
      await fn();
      await refresh();
      if (close) setModal(null);
      setMessage(success);
    } catch (error) {
      setMessage(errorText(error));
    } finally {
      setBusy(false);
    }
  }
  async function upload(file, target, id) {
    if (!file || !file.size) return;
    await api.upload(workspaceId, target, id, file);
  }
  async function download(attachment) {
    try {
      const file = await api.attachment(attachment.id);
      const link = document.createElement('a');
      link.href = URL.createObjectURL(file);
      link.download = attachment.name;
      link.click();
      URL.revokeObjectURL(link.href);
    } catch (error) {
      setMessage(errorText(error));
    }
  }
  const filesFor = (key, id) => data.attachments.filter((file) => file[key] === id);
  const Files = ({ type, id }) => {
    const files = filesFor(type, id);
    return (
      files.length > 0 && (
        <div className="files">
          <strong>Attachments</strong>
          {files.map((file) => (
            <button key={file.id} className="text-button" onClick={() => download(file)}>
              <FileText size={14} /> {file.name}
            </button>
          ))}
        </div>
      )
    );
  };

  if (loading) return <div className="center">Loading FixFlow…</div>;
  if (connectionError) return <div className="center">Unable to connect: {connectionError}</div>;
  if (!session) return <Auth onSession={setSession} />;
  if (recovery)
    return (
      <div className="center">
        <form
          className="auth-card"
          onSubmit={(event) => {
            event.preventDefault();
            const form = new FormData(event.currentTarget);
            const password = String(form.get('password') || '');
            action(async () => {
              validateNewPassword(password, String(form.get('confirm_password') || ''));
              await api.updatePassword(password);
              setRecovery(false);
            }, 'Password updated.');
          }}
        >
          <h2>Choose a new password</h2>
          <Field label="New password" name="password" type="password" required />
          <Field label="Confirm password" name="confirm_password" type="password" required />
          {message && <div className="notice">{message}</div>}
          <button disabled={busy} className="button primary">
            Update password
          </button>
        </form>
      </div>
    );
  if (!workspaceId)
    return (
      <div className="center">
        <form
          className="auth-card"
          onSubmit={(event) => {
            event.preventDefault();
            const name = new FormData(event.currentTarget).get('name');
            action(async () => {
              await api.createWorkspace(name);
              await loadMemberships();
            }, 'Workspace created.');
          }}
        >
          <Brand />
          <h2>Create your workspace</h2>
          <p>
            Get started by giving your organization a name. An owner can also add your account to an existing workspace.
          </p>
          <Field label="Workspace name" name="name" required placeholder="e.g. Northfield Farms" />
          {message && <div className="notice">{message}</div>}
          <button disabled={busy} className="button primary wide">
            Create workspace <ArrowRight size={16} />
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() => loadMemberships().catch((error) => setMessage(errorText(error)))}
          >
            Check for workspace access
          </button>
          <button
            type="button"
            className="text-button"
            onClick={() =>
              api
                .signOut()
                .then(() => setSession(null))
                .catch((error) => setMessage(errorText(error)))
            }
          >
            Sign out
          </button>
        </form>
      </div>
    );

  const nav = [
    { name: 'Overview', icon: LayoutDashboard },
    { name: 'Equipment', icon: Box },
    { name: 'Work orders', icon: ClipboardList },
    { name: 'Reports', icon: Bell },
    { name: 'Parts', icon: Wrench },
    { name: 'Analytics', icon: Activity },
    { name: 'Team', icon: ShieldCheck }
  ];
  const navigate = (name) => {
    setPage(name);
    setSelected(null);
    setMobileNav(false);
    history.replaceState(null, '', window.location.pathname);
  };
  const submitEquipment = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(
      [
        'name',
        'asset_id',
        'category',
        'manufacturer',
        'model',
        'serial_number',
        'location',
        'status',
        'assigned_person',
        'description',
        'notes'
      ].map((key) => [key, String(form.get(key) || '').trim()])
    );
    values.purchase_date = form.get('purchase_date') || null;
    action(
      async () => {
        validateAttachment(form.get('file'));
        const item = modal.item
          ? await api.update('equipment', modal.item.id, values)
          : await api.create('equipment', { ...values, workspace_id: workspaceId });
        await upload(form.get('file'), 'equipment_id', item.id);
        setSelected(item);
        setPage('Equipment');
      },
      modal.item ? 'Equipment updated.' : 'Equipment added.'
    );
  };
  const submitReport = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    action(async () => {
      validateAttachment(form.get('file'));
      const report = await api.create('reports', {
        workspace_id: workspaceId,
        equipment_id: form.get('equipment_id'),
        title: String(form.get('title')).trim(),
        description: String(form.get('description')).trim(),
        priority: form.get('priority'),
        location: String(form.get('location')).trim()
      });
      await upload(form.get('file'), 'report_id', report.id);
      setSelected(null);
      setPage('Reports');
    }, 'Problem reported.');
  };
  const submitOrder = (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const item = modal.item;
    const values = {
      title: String(form.get('title')).trim(),
      priority: form.get('priority'),
      technician_id: form.get('technician_id') || null,
      due_date: form.get('due_date') || null,
      status: form.get('status'),
      repair_notes: String(form.get('repair_notes')).trim(),
      labor_hours: Number(form.get('labor_hours')),
      parts_used: String(form.get('parts_used')).trim()
    };
    action(async () => {
      validateAttachment(form.get('file'));
      if (manager(role)) await api.update('work_orders', item.id, values);
      else await api.updateAssignedOrder(item.id, values);
      await upload(form.get('file'), 'work_order_id', item.id);
    }, 'Work order updated.');
  };

  return (
    <div className="app-shell">
      <aside className={`sidebar ${mobileNav ? 'show' : ''}`}>
        <Brand />
        <div className="workspace-select">
          <div className="workspace-icon">{workspace.workspaces.name.charAt(0).toUpperCase()}</div>
          <div>
            <span>WORKSPACE</span>
            <select
              value={workspaceId}
              onChange={(event) => {
                setWorkspaceId(event.target.value);
                setSelected(null);
              }}
            >
              {memberships.map((item) => (
                <option key={item.workspace_id} value={item.workspace_id}>
                  {item.workspaces.name}
                </option>
              ))}
            </select>
          </div>
          <ChevronDown size={16} />
        </div>
        <div className="nav-label">MAIN MENU</div>
        <nav>
          {nav.map(({ name, icon: Icon }) => (
            <button key={name} className={page === name ? 'active' : ''} onClick={() => navigate(name)}>
              <Icon size={18} />
              <span>{name}</span>
              {name === 'Reports' && unconverted.length > 0 && <em>{unconverted.length}</em>}
            </button>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="side-help">
            <div className="side-help-icon">
              <Activity size={18} />
            </div>
            <strong>Everything in its place.</strong>
            <p>Keep your team and equipment moving forward.</p>
          </div>
          <div className="profile">
            <div className="avatar">{session.user.email?.charAt(0).toUpperCase()}</div>
            <div>
              <strong>{session.user.email}</strong>
              <span>{role}</span>
            </div>
            <button
              className="icon-btn"
              title="Sign out"
              onClick={async () => {
                try {
                  await api.signOut();
                  setSession(null);
                } catch (error) {
                  setMessage(errorText(error));
                }
              }}
            >
              <LogOut size={17} />
            </button>
          </div>
        </div>
      </aside>
      <div className="main-wrap">
        <header className="topbar">
          <button className="icon-btn mobile-menu" onClick={() => setMobileNav(!mobileNav)} aria-label="Toggle menu">
            <Menu size={21} />
          </button>
          <div className="breadcrumb">
            Workspace <span>/</span> <strong>{page}</strong>
          </div>
          <div className="top-right">
            <span className={`live-dot ${live ? '' : 'disconnected'}`} />{' '}
            {live ? 'Live workspace' : 'Live updates offline'}{' '}
            <div className="top-avatar">{session.user.email?.charAt(0).toUpperCase()}</div>
          </div>
        </header>
        <main className="content">
          {message && (
            <div className="toast" role="status">
              {message}
              <button className="icon-btn" onClick={() => setMessage('')} aria-label="Dismiss">
                <X size={16} />
              </button>
            </div>
          )}
          {page === 'Overview' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">YOUR WORKSPACE AT A GLANCE</div>
                  <h1>
                    Good to see you <span className="wave">✳</span>
                  </h1>
                  <p>Here’s what’s happening across your operation today.</p>
                </div>
                <div className="heading-actions">
                  {canReport(role) && (
                    <button className="button secondary" onClick={() => setModal({ type: 'report' })}>
                      <Plus size={17} /> Report an issue
                    </button>
                  )}
                  {manager(role) && (
                    <button className="button primary" onClick={() => setModal({ type: 'equipment' })}>
                      <Plus size={17} /> Add equipment
                    </button>
                  )}
                </div>
              </div>
              <div className="stats">
                <Stat
                  label="Total equipment"
                  value={data.equipment.length}
                  icon={Box}
                  note="Assets in your workspace"
                  color="sage"
                />
                <Stat
                  label="Operational"
                  value={data.equipment.filter((item) => item.status === 'Operational').length}
                  icon={CheckCircle2}
                  note="Ready for work"
                  color="mint"
                />
                <Stat
                  label="Open work orders"
                  value={openOrders.length}
                  icon={ClipboardList}
                  note="Needs your attention"
                  color="peach"
                />
                <Stat
                  label="Issues reported"
                  value={unconverted.length}
                  icon={Bell}
                  note="Awaiting a work order"
                  color="lavender"
                />
              </div>
              <div className="dashboard-grid">
                <section className="panel orders-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Work orders</h2>
                      <p>Keep track of work that needs doing.</p>
                    </div>
                    <button className="text-button" onClick={() => navigate('Work orders')}>
                      View all <ArrowRight size={15} />
                    </button>
                  </div>
                  <OrderTable
                    orders={data.work_orders
                      .slice()
                      .sort((a, b) => b.created_at.localeCompare(a.created_at))
                      .slice(0, 5)}
                    equipmentById={equipmentById}
                    memberById={memberById}
                    onOpen={(item) => setModal({ type: 'order', item })}
                  />
                  <div className="panel-foot">
                    <span>Showing recent work orders</span>
                    <span>
                      Stay on top of your tasks <ArrowDownRight size={15} />
                    </span>
                  </div>
                </section>
                <section className="panel health-panel">
                  <div className="panel-head">
                    <div>
                      <h2>Equipment status</h2>
                      <p>A quick look at your assets.</p>
                    </div>
                    <button className="icon-btn" onClick={() => navigate('Equipment')} aria-label="View equipment">
                      <ArrowRight size={18} />
                    </button>
                  </div>
                  <div className="health-number">
                    {operationalPercent(data.equipment)}
                    <span>%</span>
                  </div>
                  <p className="health-caption">of equipment is operational</p>
                  <div className="progress">
                    <div style={{ width: `${operationalPercent(data.equipment)}%` }} />
                  </div>
                  <div className="health-list">
                    {statuses.map((status) => (
                      <div key={status}>
                        <span>
                          <i className={`status-dot ${badgeClass(status)}`} />
                          {status}
                        </span>
                        <strong>{data.equipment.filter((item) => item.status === status).length}</strong>
                      </div>
                    ))}
                  </div>
                </section>
              </div>
              <section className="panel equipment-preview">
                <div className="panel-head">
                  <div>
                    <h2>Your equipment</h2>
                    <p>The assets that keep your operation going.</p>
                  </div>
                  <button className="text-button" onClick={() => navigate('Equipment')}>
                    View equipment <ArrowRight size={15} />
                  </button>
                </div>
                <EquipmentTable items={data.equipment.slice(0, 5)} onOpen={setSelectedAndPage} />
              </section>
              <div className="bottom-note">
                <span>✦ &nbsp; A little maintenance goes a long way.</span>
                <span>MADE FOR THE WORK THAT MATTERS</span>
              </div>
            </>
          )}
          {page === 'Equipment' && !selected && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">ASSET REGISTRY</div>
                  <h1>Equipment</h1>
                  <p>All your equipment, organized in one place.</p>
                </div>
                <div className="heading-actions">
                  {canReport(role) && (
                    <button className="button secondary" onClick={() => setModal({ type: 'report' })}>
                      <Plus size={17} /> Report an issue
                    </button>
                  )}
                  {manager(role) && (
                    <button className="button primary" onClick={() => setModal({ type: 'equipment' })}>
                      <Plus size={17} /> Add equipment
                    </button>
                  )}
                </div>
              </div>
              <section className="panel">
                <div className="toolbar">
                  <div className="search">
                    <Search size={17} />
                    <input
                      placeholder="Search equipment..."
                      value={search}
                      onChange={(event) => setSearch(event.target.value)}
                    />
                  </div>
                  <select
                    aria-label="Filter by status"
                    value={filter}
                    onChange={(event) => setFilter(event.target.value)}
                  >
                    {['All statuses', ...statuses].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                  <select aria-label="Sort equipment" value={sort} onChange={(event) => setSort(event.target.value)}>
                    {['Newest', 'Name A–Z', 'Asset ID'].map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </div>
                <EquipmentTable items={visibleEquipment} onOpen={setSelected} />
              </section>
            </>
          )}
          {page === 'Equipment' && selected && (
            <>
              <button
                className="back"
                onClick={() => {
                  setSelected(null);
                  history.replaceState(null, '', window.location.pathname);
                }}
              >
                ← All equipment
              </button>
              <div className="heading">
                <div>
                  <div className="eyebrow">EQUIPMENT DETAILS · {selected.asset_id}</div>
                  <h1>{selected.name}</h1>
                  <p>
                    <MapPin size={15} /> {selected.location || 'No location set'} &nbsp;{' '}
                    <Badge value={selected.status} />
                  </p>
                </div>
                <div className="heading-actions">
                  {canReport(role) && (
                    <button
                      className="button secondary"
                      onClick={() => setModal({ type: 'report', equipment: selected.id })}
                    >
                      <Plus size={17} /> Report an issue
                    </button>
                  )}
                  {manager(role) && (
                    <button className="button primary" onClick={() => setModal({ type: 'equipment', item: selected })}>
                      <Settings2 size={16} /> Edit equipment
                    </button>
                  )}
                </div>
              </div>
              <div className="detail-grid">
                <section className="panel detail-panel">
                  <h2>Asset information</h2>
                  <div className="detail-list">
                    {[
                      ['Category', selected.category],
                      ['Manufacturer', selected.manufacturer],
                      ['Model', selected.model],
                      ['Serial number', selected.serial_number],
                      ['Purchase date', selected.purchase_date],
                      ['Assigned person', selected.assigned_person],
                      ['Description', selected.description],
                      ['Notes', selected.notes]
                    ].map(([label, value]) => (
                      <div key={label}>
                        <span>{label}</span>
                        <strong>{value || '—'}</strong>
                      </div>
                    ))}
                  </div>
                  {selected.location && (
                    <a
                      className="text-button"
                      target="_blank"
                      rel="noreferrer"
                      href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(selected.location)}`}
                    >
                      <MapPin size={15} /> Find location on map
                    </a>
                  )}
                  <Files type="equipment_id" id={selected.id} />
                </section>
                <section className="panel qr-panel">
                  <div className="qr-icon">
                    <QrCode size={19} />
                  </div>
                  <h2>Equipment QR code</h2>
                  <p>Scan to open this asset’s page. Sign-in and workspace access are required.</p>
                  {qr && <img src={qr} alt={`QR code for ${selected.name}`} />}
                  <a className="button secondary" href={qr} download={`${selected.asset_id}-qr.png`}>
                    Download QR code
                  </a>
                  <small>Use your deployed app URL for codes that need to work on other devices.</small>
                </section>
              </div>
              <section className="panel equipment-preview">
                <div className="panel-head">
                  <div>
                    <h2>Maintenance history</h2>
                    <p>Work recorded against this equipment.</p>
                  </div>
                </div>
                <OrderTable
                  orders={data.work_orders.filter((item) => item.equipment_id === selected.id)}
                  equipmentById={equipmentById}
                  memberById={memberById}
                  onOpen={(item) => setModal({ type: 'order', item })}
                />
              </section>
            </>
          )}
          {page === 'Work orders' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">KEEP WORK MOVING</div>
                  <h1>Work orders</h1>
                  <p>Assign, manage, and complete maintenance work.</p>
                </div>
              </div>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>All work orders</h2>
                    <p>Click a work order to view its details.</p>
                  </div>
                </div>
                <OrderTable
                  orders={data.work_orders.slice().sort((a, b) => b.created_at.localeCompare(a.created_at))}
                  equipmentById={equipmentById}
                  memberById={memberById}
                  onOpen={(item) => setModal({ type: 'order', item })}
                />
              </section>
            </>
          )}
          {page === 'Reports' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">STAY AHEAD OF ISSUES</div>
                  <h1>Problem reports</h1>
                  <p>Track issues reported by your team.</p>
                </div>
                {canReport(role) && (
                  <button className="button primary" onClick={() => setModal({ type: 'report' })}>
                    <Plus size={17} /> Report an issue
                  </button>
                )}
              </div>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Reports</h2>
                    <p>Convert a report into a work order when it’s ready.</p>
                  </div>
                </div>
                {data.reports.length === 0 ? (
                  <Empty text="No problems reported yet." />
                ) : (
                  <div className="cards-list">
                    {data.reports
                      .slice()
                      .sort((a, b) => b.created_at.localeCompare(a.created_at))
                      .map((report) => {
                        const order = data.work_orders.find((item) => item.report_id === report.id);
                        return (
                          <article className="report-card" key={report.id}>
                            <div>
                              <div className="report-title">
                                {report.title} <Badge value={report.priority} />
                              </div>
                              <p>
                                {equipmentById(report.equipment_id)?.name} · {report.location || 'No location'} ·{' '}
                                {formatDate(report.created_at)}
                              </p>
                              <p>{report.description || 'No description provided.'}</p>
                              <small>Reported by {memberById(report.reporter_id)}</small>
                              <Files type="report_id" id={report.id} />
                            </div>
                            {order ? (
                              <button
                                className="button secondary small"
                                onClick={() => {
                                  setPage('Work orders');
                                  setModal({ type: 'order', item: order });
                                }}
                              >
                                View WO-{order.number}
                              </button>
                            ) : manager(role) ? (
                              <button
                                className="button secondary small"
                                disabled={busy}
                                onClick={() =>
                                  action(async () => {
                                    await api.convertReport(report.id);
                                  }, 'Work order created.')
                                }
                              >
                                Create work order
                              </button>
                            ) : (
                              <span className="muted">Awaiting review</span>
                            )}
                          </article>
                        );
                      })}
                  </div>
                )}
              </section>
            </>
          )}
          {page === 'Parts' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">INVENTORY</div>
                  <h1>Parts</h1>
                  <p>Know what’s on hand before the work begins.</p>
                </div>
                {manager(role) && (
                  <button className="button primary" onClick={() => setModal({ type: 'part' })}>
                    <Plus size={17} /> Add part
                  </button>
                )}
              </div>
              <section className="panel">
                {data.parts.length === 0 ? (
                  <Empty text="No parts added yet." />
                ) : (
                  <div className="table-wrap">
                    <table>
                      <thead>
                        <tr>
                          <th>PART</th>
                          <th>SKU</th>
                          <th>QUANTITY</th>
                          <th>LOCATION</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {data.parts.map((part) => (
                          <tr key={part.id}>
                            <td>
                              <strong>{part.name}</strong>
                            </td>
                            <td>{part.sku || '—'}</td>
                            <td>
                              {part.quantity} {part.unit}
                            </td>
                            <td>{part.location || '—'}</td>
                            <td>
                              {manager(role) && (
                                <button className="text-button" onClick={() => setModal({ type: 'part', item: part })}>
                                  Edit
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
              <p className="hint">
                Inventory quantities are maintained manually; recording parts on a work order does not deduct stock.
              </p>
            </>
          )}
          {page === 'Analytics' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">THE BIG PICTURE</div>
                  <h1>Analytics</h1>
                  <p>Insights calculated from your workspace’s real records.</p>
                </div>
              </div>
              <div className="stats">
                <Stat
                  label="Completed repairs"
                  value={data.work_orders.filter((item) => item.status === 'Completed').length}
                  icon={CheckCircle2}
                  note="All time"
                  color="mint"
                />
                <Stat
                  label="Labor hours"
                  value={data.work_orders.reduce((sum, item) => sum + Number(item.labor_hours), 0).toFixed(1)}
                  icon={Clock3}
                  note="Recorded on work orders"
                  color="sage"
                />
                <Stat label="Reported issues" value={data.reports.length} icon={Bell} note="All time" color="peach" />
                <Stat
                  label="Out of service"
                  value={data.equipment.filter((item) => item.status === 'Out of Service').length}
                  icon={Activity}
                  note="Equipment assets"
                  color="lavender"
                />
              </div>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Issues by equipment</h2>
                    <p>Report counts help identify recurring problems.</p>
                  </div>
                </div>
                {data.equipment.length ? (
                  <div className="health-list analytics-list">
                    {data.equipment.map((item) => (
                      <div key={item.id}>
                        <span>
                          {item.name} <small> · {item.asset_id}</small>
                        </span>
                        <strong>
                          {data.reports.filter((report) => report.equipment_id === item.id).length} reports
                        </strong>
                      </div>
                    ))}
                  </div>
                ) : (
                  <Empty text="Add equipment to see reliability insights." />
                )}
              </section>
            </>
          )}
          {page === 'Team' && (
            <>
              <div className="heading">
                <div>
                  <div className="eyebrow">YOUR PEOPLE</div>
                  <h1>Team</h1>
                  <p>Manage who has access to this workspace.</p>
                </div>
                {role === 'Owner' && (
                  <button className="button primary" onClick={() => setModal({ type: 'member' })}>
                    <Plus size={17} /> Add team member
                  </button>
                )}
              </div>
              <section className="panel">
                <div className="panel-head">
                  <div>
                    <h2>Workspace members</h2>
                    <p>Members must create an account before they can be added.</p>
                  </div>
                </div>
                <div className="table-wrap">
                  <table>
                    <thead>
                      <tr>
                        <th>MEMBER</th>
                        <th>ROLE</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.members.map((member) => (
                        <tr key={member.user_id}>
                          <td>
                            <strong>{member.email}</strong>
                          </td>
                          <td>{member.role}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </main>
      </div>
      {modal?.type === 'equipment' && (
        <Modal title={modal.item ? 'Edit equipment' : 'Add equipment'} onClose={() => setModal(null)}>
          <form onSubmit={submitEquipment}>
            <div className="form-grid">
              <Field label="Equipment name" name="name" defaultValue={modal.item?.name} required />
              <Field label="Asset ID" name="asset_id" defaultValue={modal.item?.asset_id} required />
              <Field label="Category" name="category" defaultValue={modal.item?.category} />
              <Field
                label="Status"
                name="status"
                defaultValue={modal.item?.status || 'Operational'}
                options={statuses}
              />
              <Field label="Manufacturer" name="manufacturer" defaultValue={modal.item?.manufacturer} />
              <Field label="Model" name="model" defaultValue={modal.item?.model} />
              <Field label="Serial number" name="serial_number" defaultValue={modal.item?.serial_number} />
              <Field label="Purchase date" name="purchase_date" type="date" defaultValue={modal.item?.purchase_date} />
              <Field label="Location" name="location" defaultValue={modal.item?.location} />
              <Field label="Assigned person" name="assigned_person" defaultValue={modal.item?.assigned_person} />
            </div>
            <Field label="Description" name="description" type="textarea" defaultValue={modal.item?.description} />
            <Field label="Notes" name="notes" type="textarea" defaultValue={modal.item?.notes} />
            <Field label="Image or document (up to 4 MiB)" name="file" type="file" />
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button disabled={busy} className="button primary">
                Save equipment
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal?.type === 'report' && (
        <Modal title="Report a problem" onClose={() => setModal(null)}>
          <form onSubmit={submitReport}>
            <Field
              label="Equipment"
              name="equipment_id"
              required
              defaultValue={modal.equipment || ''}
              options={[
                { value: '', label: 'Select equipment' },
                ...data.equipment.map((item) => ({ value: item.id, label: `${item.name} · ${item.asset_id}` }))
              ]}
            />
            <Field label="Problem title" name="title" required placeholder="What’s going wrong?" />
            <Field label="Description" name="description" type="textarea" placeholder="Add any useful details..." />
            <div className="form-grid">
              <Field label="Priority" name="priority" options={priorities} defaultValue="Medium" />
              <Field label="Location" name="location" />
            </div>
            <Field label="Photo or attachment (up to 4 MiB)" name="file" type="file" />
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button disabled={busy} className="button primary">
                Submit report
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal?.type === 'order' && (
        <Modal title={`Work order WO-${modal.item.number}`} onClose={() => setModal(null)}>
          <form onSubmit={submitOrder}>
            <p className="modal-intro">
              {equipmentById(modal.item.equipment_id)?.name} · Created {formatDate(modal.item.created_at)}
              {modal.item.completed_at && ` · Completed ${formatDate(modal.item.completed_at)}`}
            </p>
            {manager(role) ? (
              <>
                <Field label="Title" name="title" defaultValue={modal.item.title} required />
                <div className="form-grid">
                  <Field label="Priority" name="priority" defaultValue={modal.item.priority} options={priorities} />
                  <Field
                    label="Assigned technician"
                    name="technician_id"
                    defaultValue={modal.item.technician_id || ''}
                    options={[
                      { value: '', label: 'Unassigned' },
                      ...data.members
                        .filter((member) => ['Technician', 'Manager', 'Owner'].includes(member.role))
                        .map((member) => ({ value: member.user_id, label: member.email }))
                    ]}
                  />
                  <Field label="Due date" name="due_date" type="date" defaultValue={modal.item.due_date} />
                  <Field label="Status" name="status" defaultValue={modal.item.status} options={orderStatuses} />
                </div>
              </>
            ) : (
              <>
                <p>
                  <strong>{modal.item.title}</strong> · <Badge value={modal.item.priority} /> ·{' '}
                  {memberById(modal.item.technician_id)}
                </p>
                <input type="hidden" name="title" value={modal.item.title} />
                <input type="hidden" name="priority" value={modal.item.priority} />
                <Field label="Status" name="status" defaultValue={modal.item.status} options={orderStatuses} />
              </>
            )}
            <Field label="Repair notes" name="repair_notes" type="textarea" defaultValue={modal.item.repair_notes} />
            <div className="form-grid">
              <Field
                label="Labor hours"
                name="labor_hours"
                type="number"
                step="0.25"
                min="0"
                defaultValue={modal.item.labor_hours}
              />
              <Field
                label="Parts used"
                name="parts_used"
                defaultValue={modal.item.parts_used}
                placeholder="Names and quantities"
              />
            </div>
            <Files type="work_order_id" id={modal.item.id} />
            {manager(role) || (role === 'Technician' && modal.item.technician_id === session.user.id) ? (
              <>
                <Field label="Attachment (up to 4 MiB)" name="file" type="file" />
                <div className="modal-actions">
                  <button type="button" className="button secondary" onClick={() => setModal(null)}>
                    Cancel
                  </button>
                  <button disabled={busy} className="button primary">
                    Save work order
                  </button>
                </div>
              </>
            ) : (
              <div className="hint">Only managers and the assigned technician can update this work order.</div>
            )}
          </form>
        </Modal>
      )}
      {modal?.type === 'part' && (
        <Modal title={modal.item ? 'Edit part' : 'Add part'} onClose={() => setModal(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              const values = {
                name: String(form.get('name')).trim(),
                sku: String(form.get('sku')).trim(),
                quantity: Number(form.get('quantity')),
                unit: String(form.get('unit')).trim(),
                location: String(form.get('location')).trim()
              };
              action(async () => {
                if (modal.item) await api.update('parts', modal.item.id, values);
                else await api.create('parts', { ...values, workspace_id: workspaceId });
              }, 'Part saved.');
            }}
          >
            <Field label="Part name" name="name" defaultValue={modal.item?.name} required />
            <div className="form-grid">
              <Field label="SKU" name="sku" defaultValue={modal.item?.sku} />
              <Field
                label="Quantity"
                name="quantity"
                type="number"
                step="any"
                min="0"
                defaultValue={modal.item?.quantity ?? 0}
                required
              />
              <Field label="Unit" name="unit" defaultValue={modal.item?.unit || 'each'} />
              <Field label="Location" name="location" defaultValue={modal.item?.location} />
            </div>
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button disabled={busy} className="button primary">
                Save part
              </button>
            </div>
          </form>
        </Modal>
      )}
      {modal?.type === 'member' && (
        <Modal title="Add team member" onClose={() => setModal(null)}>
          <form
            onSubmit={(event) => {
              event.preventDefault();
              const form = new FormData(event.currentTarget);
              action(async () => {
                await api.addMember(workspaceId, form.get('email'), form.get('role'));
              }, 'Team member added.');
            }}
          >
            <p className="modal-intro">
              The person must sign up before you add them. Adding an existing member updates their role.
            </p>
            <Field label="Account email" name="email" type="email" required />
            <Field
              label="Role"
              name="role"
              options={['Manager', 'Technician', 'Reporter', 'Viewer']}
              defaultValue="Technician"
            />
            <div className="modal-actions">
              <button type="button" className="button secondary" onClick={() => setModal(null)}>
                Cancel
              </button>
              <button disabled={busy} className="button primary">
                Add member
              </button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
  function setSelectedAndPage(item) {
    setSelected(item);
    setPage('Equipment');
  }
}

function Stat({ label, value, icon: Icon, note, color }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span>{label}</span>
        <div className={`stat-icon ${color}`}>
          <Icon size={19} />
        </div>
      </div>
      <strong>{value}</strong>
      <div className="stat-note">{note}</div>
    </div>
  );
}
function Empty({ text }) {
  return (
    <div className="empty">
      <div>
        <Box size={22} />
      </div>
      <strong>Nothing here yet</strong>
      <p>{text}</p>
    </div>
  );
}
function EquipmentTable({ items, onOpen }) {
  return items.length === 0 ? (
    <Empty text="Your equipment will appear here once it’s added." />
  ) : (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>EQUIPMENT</th>
            <th>ASSET ID</th>
            <th>LOCATION</th>
            <th>STATUS</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {items.map((item) => (
            <tr key={item.id} onClick={() => onOpen(item)} className="clickable">
              <td>
                <div className="asset-cell">
                  <div className="asset-icon">
                    <Box size={18} />
                  </div>
                  <div>
                    <strong>{item.name}</strong>
                    <small>{item.category || 'Uncategorized'}</small>
                  </div>
                </div>
              </td>
              <td>{item.asset_id}</td>
              <td>{item.location || '—'}</td>
              <td>
                <Badge value={item.status} />
              </td>
              <td>
                <ArrowRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function OrderTable({ orders, equipmentById, memberById, onOpen }) {
  return orders.length === 0 ? (
    <Empty text="Work orders will appear here when reports are converted." />
  ) : (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>WORK ORDER</th>
            <th>EQUIPMENT</th>
            <th>ASSIGNEE</th>
            <th>PRIORITY</th>
            <th>STATUS</th>
            <th>DUE</th>
          </tr>
        </thead>
        <tbody>
          {orders.map((item) => (
            <tr key={item.id} className="clickable" onClick={() => onOpen(item)}>
              <td>
                <strong>{item.title}</strong>
                <small>WO-{item.number}</small>
              </td>
              <td>{equipmentById(item.equipment_id)?.name || '—'}</td>
              <td>{memberById(item.technician_id)}</td>
              <td>
                <Badge value={item.priority} />
              </td>
              <td>
                <Badge value={item.status} />
              </td>
              <td>{formatDate(item.due_date)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
