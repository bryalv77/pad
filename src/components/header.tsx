import { LayoutGrid, NotebookPen } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AccountMenu } from '@/components/auth/account-menu'
import { ThemeToggle } from '@/components/theme-toggle'
import { Button } from '@/components/ui/button'

export function Header({ children }: { children?: React.ReactNode }) {
  return (
    <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b bg-background/80 px-4 backdrop-blur print:hidden">
      <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight">
        <NotebookPen className="size-5" />
        Pad
      </Link>
      <Button render={<Link to="/apps" />} nativeButton={false} variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
        <LayoutGrid className="size-3.5" />
        Apps
      </Button>
      <div className="ml-auto flex items-center gap-1">
        {children}
        <AccountMenu />
        <ThemeToggle />
      </div>
    </header>
  )
}
