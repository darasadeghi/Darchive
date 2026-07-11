import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth'
import Login from './Login'
import Collection from './Collection'
import PublicCollection from './PublicCollection'
import './App.css'

export default function App() {
  const { user, loading } = useAuth()

  if (loading) {
    return <div className="boot">Loading…</div>
  }

  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/" replace /> : <Login />} />
      <Route path="/c/:slug" element={<PublicCollection />} />
      <Route path="/" element={user ? <Collection /> : <Navigate to="/login" replace />} />
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  )
}
