import { project, type Projection } from './project'
import type { GameState, Operation } from './types'

export type CommitBody = Omit<Operation, 'id' | 'seq'>

export function commit(state: GameState, draft: (projection: Projection, seq: number) => CommitBody): GameState {
  const projection = project(state)
  const seq = state.seq + 1
  const body = draft(projection, seq)
  const operation: Operation = { ...body, id: `op-${seq}`, seq }
  return {
    ...state,
    seq,
    operations: [...state.operations, operation],
    notice: null,
    lastNote: operation.note,
  }
}
