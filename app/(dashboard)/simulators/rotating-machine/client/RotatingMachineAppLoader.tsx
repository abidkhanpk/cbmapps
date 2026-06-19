'use client'

import dynamic from 'next/dynamic'

const RotatingMachineApp = dynamic(() => import('./RotatingMachineApp'), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center py-16">
      <div className="rounded-lg bg-slate-900/5 px-8 py-6 text-center">
        <p className="text-sm font-semibold tracking-wide text-slate-500">
          Preparing rotating-machine simulator…
        </p>
      </div>
    </div>
  ),
})

export function RotatingMachineAppLoader() {
  return <RotatingMachineApp />
}
