import Layout from '@theme/Layout'
import type { ReactNode } from 'react'
import Tune from '../tune/page/Tune.tsx'

export default function TunePage(): ReactNode {
  return (
    <Layout
      title="Tune a filament"
      description="Which test print next for a spool on the Bambu Lab H3C, what to read on it, and a log of the values that count. Runs in the browser, sends nothing."
    >
      <Tune />
    </Layout>
  )
}
