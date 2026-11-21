import Sidebar from './Sidebar'
import type { ReactNode } from 'react'

type MainLayoutProps = {
  children: ReactNode
}

function MainLayout({ children }: MainLayoutProps) {
  return (
    <div className="main-layout">
      <Sidebar />
      <main className="main-content">{children}</main>
    </div>
  )
}

export default MainLayout
