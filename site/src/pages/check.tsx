import Layout from '@theme/Layout'
import type { ReactNode } from 'react'
import Check from '../check/page/Check.tsx'

export default function CheckPage(): ReactNode {
  return (
    <Layout
      title="Check a sliced file"
      description="Drop in a file sliced for the Bambu Lab H3C and see what will go wrong and which setting fixes it. Runs in the browser, sends nothing."
    >
      <Check />
    </Layout>
  )
}
