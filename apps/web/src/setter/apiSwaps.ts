// Round 4, track W: swap the grade or colour of two climbs of one day, or change your own climb's pair.
import { SetterClimbSchema, SwapResultSchema, type ChangePair, type SetterClimb, type SwapBody, type SwapResult } from '@vekt/shared';
import { call } from './api';

export const swapClimbs = async (b: SwapBody): Promise<SwapResult> => SwapResultSchema.parse(await call('POST', '/climbs/swap', b));

export const changePair = async (id: string, b: ChangePair): Promise<SetterClimb> => SetterClimbSchema.parse(await call('PUT', `/climbs/${id}/pair`, b));

export const markFinished = async (id: string, b: { version: number; finished: boolean }): Promise<SetterClimb> => SetterClimbSchema.parse(await call('PUT', `/climbs/${id}/finished`, b));
