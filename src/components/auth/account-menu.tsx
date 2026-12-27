import { LayoutGrid, LogIn, LogOut, User } from 'lucide-react'
import { Link } from 'react-router-dom'
import { useOptionalAuth } from '@/components/auth/use-auth'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'

export function AccountMenu() {
  const auth = useOptionalAuth()
  if (!auth) return null
  const { user, openAuthDialog, signOut } = auth

  if (!user) {
    return (
      <Button type="button" variant="ghost" size="sm" onClick={() => openAuthDialog('signin')} className="gap-1.5">
        <LogIn className="size-3.5" />
        <span className="hidden sm:inline">Sign in</span>
      </Button>
    )
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button type="button" variant="outline" size="sm" className="gap-1.5">
            <User className="size-3.5" />
            <span className="max-w-28 truncate">{user.name || user.email}</span>
          </Button>
        }
      />
      <DropdownMenuContent align="end" className="w-56">
        <div className="px-2 py-1.5">
          <p className="truncate text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted-foreground">{user.email}</p>
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem render={<Link to="/apps" />}>
          <LayoutGrid className="mr-2 size-4" />
          All Apps
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut className="mr-2 size-4" />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
