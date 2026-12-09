import { Outlet } from 'react-router'

function Layout() {
  return (
    <div className='relative flex h-dvh w-full flex-col'>
      <div className="flex-1 min-h-0">
        <Outlet />
      </div>
    </div>
  )
}

export default Layout
