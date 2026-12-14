import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router-dom'
import './index.css'
import Layout from './Layout.tsx'
import EntryPage from './Pages/Entry/EntryPage.tsx'
import AuthCallback from './Pages/Entry/AuthCallback.tsx'
import Login from './Pages/Entry/Login.tsx'
import Register from './Pages/Entry/Register.tsx'
import Home from './Pages/Home/WorkflowDashboard.tsx'
import ServiceCallback from './Pages/Services/ServiceCallback.tsx'

const router = createBrowserRouter([
    {
        element: <Layout />,
        children: [
            { path: '/', element: <EntryPage /> },
            { path: '/login', element: <Login /> },
            { path: '/register', element: <Register /> },
            { path: '/auth/callback/:provider', element: <AuthCallback /> },
            { path: '/home', element: <Home /> },
            { path: '/services/callback/:service', element: <ServiceCallback /> },
        ],
    },
])

createRoot(document.getElementById('root')!).render(
    <StrictMode>
        <Suspense fallback={<div>Chargement...</div>}>
            <RouterProvider router={router} />
        </Suspense>
    </StrictMode>,
)

