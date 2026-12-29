export type YoutubeVideo = {id:string;snippet?:{channelId?:string;liveBroadcastContent?:string;title?:string};liveStreamingDetails?:{actualStartTime?:string;actualEndTime?:string}}
export function confirmedLive(item:YoutubeVideo,channel:string,now=Date.now()){
 const started=Date.parse(item.liveStreamingDetails?.actualStartTime??'')
 return item.snippet?.channelId===channel && item.snippet.liveBroadcastContent==='live' && Number.isFinite(started) && started<=now && !item.liveStreamingDetails?.actualEndTime
}
