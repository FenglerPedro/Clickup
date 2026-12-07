import { lazy, Suspense, useState } from 'react'
import { Navigate, Route, Routes, useNavigate, useParams, Outlet } from 'react-router-dom'
import { useAuth } from './lib/auth'
import { supabase } from './lib/supabase'
import { useQueryClient } from '@tanstack/react-query'
import { useWorkspaces, WorkspaceProvider, useWs } from './lib/data'
import { Button, FullSpinner, Logo, inputCls, toast } from './components/ui'
import Layout from './components/Layout'
import Login from './pages/Login'

const Home = lazy(() => import('./pages/Home'))
const Inbox = lazy(() => import('./pages/Inbox'))
const TaskScope = lazy(() => import('./pages/TaskScope'))
const Docs = lazy(() => import('./pages/Docs'))
const Goals = lazy(() => import('./pages/Goals'))
const Time = lazy(() => import('./pages/Time'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Settings = lazy(() => import('./pages/Settings'))

function RequireAuth() {
  const { session, user, loading } = useAuth()
  if (loading) return <FullSpinner />
  if (!session) return <Navigate to="/login" replace />
  if (!user) return <FullSpinner />
  return <Outlet />
}

export function CreateWorkspace({ first }: { first?: boolean }) {
  const [name, setName] = useState(''); const [busy, setBusy] = useState(false)
  const nav = useNavigate(); const qc = useQueryClient(); const { signOut, user } = useAuth()
  const go = async (e: React.FormEvent) => {
    e.preventDefault(); setBusy(true)
    const { data, error } = await supabase.rpc('create_workspace', { p_name: name.trim() })
    setBusy(false)
    if (error) return toast(error.message, 'error')
    await qc.invalidateQueries({ queryKey: ['workspaces'] })
    localStorage.setItem('fup-ws', data as string)
    nav(`/w/${data}/home`)
  }
  return (
    <div className="h-full flex items-center justify-center p-6">
      <form onSubmit={go} className="w-full max-w-sm space-y-4 bg-surface border border-line rounded-2xl p-6 shadow-sm">
        <Logo size={44} />
        <h1 className="text-xl font-bold">{first ? `Bem-vindo, ${user?.name.split(' ')[0]}!` : 'Novo workspace'}</h1>
        <p className="text-sm text-muted">{first ? 'Crie seu primeiro workspace — a "casa" do seu negócio. Se alguém já te convidou, entre com o mesmo e-mail do convite.' : 'Um workspace separa equipes, clientes ou empresas.'}</p>
        <input autoFocus className={inputCls} placeholder="Nome (ex.: Fengler)" value={name} onChange={(e) => setName(e.target.value)} required />
        <Button type="submit" className="w-full" loading={busy}>Criar workspace</Button>
        {first && <button type="button" className="text-xs text-muted w-full" onClick={signOut}>Sair</button>}
      </form>
    </div>
  )
}

function Root() {
  const { data, isLoading } = useWorkspaces()
  if (isLoading) return <FullSpinner />
  if (!data?.length) return <CreateWorkspace first />
  const last = localStorage.getItem('fup-ws')
  const id = data.find((w) => w.id === last)?.id ?? data[0].id
  return <Navigate to={`/w/${id}/home`} replace />
}

function WsShell() {
  const { wsId } = useParams()
  return (
    <WorkspaceProvider key={wsId} wsId={wsId!}>
      <Gate />
    </WorkspaceProvider>
  )
}
function Gate() {
  const { loading, ws, wsId } = useWs()
  if (loading) return <FullSpinner />
  if (!ws) return <div className="p-10 text-center"><p className="mb-4">Workspace não encontrado ou sem acesso.</p><Button onClick={() => { localStorage.removeItem('fup-ws'); location.href = '/' }}>Voltar</Button></div>
  localStorage.setItem('fup-ws', wsId)
  return (
    <Layout>
      <Suspense fallback={<FullSpinner />}><Outlet /></Suspense>
    </Layout>
  )
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route element={<RequireAuth />}>
        <Route path="/" element={<Root />} />
        <Route path="/new-workspace" element={<CreateWorkspace />} />
        <Route path="/w/:wsId" element={<WsShell />}>
          <Route index element={<Navigate to="home" replace />} />
          <Route path="home" element={<Home />} />
          <Route path="inbox" element={<Inbox />} />
          <Route path="all" element={<TaskScope scope="all" />} />
          <Route path="s/:id" element={<TaskScope scope="space" />} />
          <Route path="f/:id" element={<TaskScope scope="folder" />} />
          <Route path="l/:id" element={<TaskScope scope="list" />} />
          <Route path="docs" element={<Docs />} />
          <Route path="docs/:docId" element={<Docs />} />
          <Route path="goals" element={<Goals />} />
          <Route path="time" element={<Time />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="settings" element={<Settings />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  )
}
