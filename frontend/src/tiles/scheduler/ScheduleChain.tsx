import { Fragment } from 'react'
import { FadeText } from '../../components/ui/FadeText'
import type { ChainStep } from './scheduleInfo'

const STEP = 'bg-elevated flex w-[244px] flex-none flex-col gap-1 p-3 phone:w-full'

function Step({ step, index }: { step: ChainStep; index: number }) {
  return (
    <div className="flex flex-none flex-col gap-2">
      <div className={STEP}>
        <span className="text-text-muted">{index === 0 ? 'When' : `Step ${index}`}</span>
        <FadeText className="text-sm font-semibold">{step.title}</FadeText>
        {step.detail && <FadeText className="text-text-secondary">{step.detail}</FadeText>}
      </div>
      {step.branches.map((b) => (
        <div
          key={b.id}
          className={`${STEP} outline-border-hover outline-1 -outline-offset-1 outline-dashed`}
        >
          <span className="text-text-muted">{b.port}</span>
          <FadeText>{b.title}</FadeText>
        </div>
      ))}
    </div>
  )
}

/**
 * The blocks of a schedule left to right: when it starts, then each step. On
 * a phone's width they run top to bottom instead, each the full width.
 */
export function ScheduleChain({ columns }: { columns: ChainStep[][] }) {
  return (
    <div className="fade-end phone:flex-col phone:items-stretch phone:overflow-visible phone:[mask-image:none] flex items-start overflow-x-auto">
      {columns.map((column, index) => (
        <Fragment key={column.map((s) => s.id).join()}>
          {index > 0 && (
            <span className="bg-border-subtle phone:mt-0 phone:ml-6 phone:h-3 phone:w-px mt-8 h-px w-7 flex-none" />
          )}
          <div className="flex flex-none flex-col gap-2">
            {column.map((step) => (
              <Step key={step.id} step={step} index={index} />
            ))}
          </div>
        </Fragment>
      ))}
    </div>
  )
}
