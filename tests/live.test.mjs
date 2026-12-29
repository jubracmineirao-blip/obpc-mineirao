import {test} from 'node:test'
import assert from 'node:assert/strict'
import {confirmedLive} from '../supabase/functions/verify-obpc-live/validation.ts'
test('ao vivo exige canal correto, início real e ausência de encerramento',()=>{
 const now=Date.parse('2026-12-19T12:00:00Z')
 const item={id:'abcdefghijk',snippet:{channelId:'oficial',liveBroadcastContent:'live'},liveStreamingDetails:{actualStartTime:'2026-12-19T11:00:00Z'}}
 assert.equal(confirmedLive(item,'oficial',now),true)
 assert.equal(confirmedLive(item,'outro',now),false)
 assert.equal(confirmedLive({...item,liveStreamingDetails:{}},'oficial',now),false)
 assert.equal(confirmedLive({...item,liveStreamingDetails:{...item.liveStreamingDetails,actualEndTime:'2026-12-19T11:30:00Z'}},'oficial',now),false)
 assert.equal(confirmedLive({...item,snippet:{...item.snippet,liveBroadcastContent:'upcoming'}},'oficial',now),false)
 assert.equal(confirmedLive({...item,liveStreamingDetails:{actualStartTime:'2026-12-20T00:00:00Z'}},'oficial',now),false)
})
