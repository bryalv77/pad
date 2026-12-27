import { ArrowLeft } from 'lucide-react'
import { Link } from 'react-router-dom'
import { AppHub } from '@/components/apps/app-hub'
import { Header } from '@/components/header'
import { Button } from '@/components/ui/button'

export default function AppsPage() {
  return (
    <div className="flex min-h-svh flex-col">
      <Header>
        <Button render={<Link to="/" />} nativeButton={false} variant="ghost" size="sm" className="gap-1.5">
          <ArrowLeft className="size-3.5" />
          Home
        </Button>
      </Header>
      <main className="flex-1 px-4 py-8">
        <AppHub />
      </main>
    </div>
  )
}
