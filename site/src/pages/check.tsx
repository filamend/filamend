import Layout from '@theme/Layout'
import type { ReactNode } from 'react'
import Check from '../check/page/Check.tsx'

export default function CheckPage(): ReactNode {
  return (
    <Layout
      title="Choose a preset, check a sliced file"
      description="Before slicing: a print preset for your model on the Bambu Lab H3C. After slicing: what will go wrong and which setting fixes it. Runs in the browser, sends nothing."
    >
      <Check />
    </Layout>
  )
}
