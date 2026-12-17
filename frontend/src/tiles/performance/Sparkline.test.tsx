import { describe, it, expect, afterEach } from 'vitest'
import { render, cleanup } from '@testing-library/react'
import { Sparkline } from './Sparkline'

afterEach(cleanup)

const series = (values: (number | null)[], step = false) => ({
  data: values.map((value, i) => ({ ts: i, value })),
  domain: [0, 10] as [number, number],
  ticks: [],
  format: String,
  readoutText: String,
  stroke: 'var(--accent)',
  step,
})

describe('Sparkline', () => {
  it('draws a separate line on each side of a missing sample', () => {
    const { container } = render(<Sparkline series={[series([1, 2, null, 3, 4])]} />)
    expect(container.querySelectorAll('polyline')).toHaveLength(2)
  })

  it('steps a count instead of ramping it', () => {
    const { container } = render(<Sparkline series={[series([0, 5], true)]} />)
    // Flat to the next sample, then the jump: three points for two samples.
    expect(container.querySelector('polyline')?.getAttribute('points')?.split(' ')).toHaveLength(3)
  })
})
