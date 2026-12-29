export const mountains = ['Colorado Rockies','Swiss Alps','Canadian Wilderness','Japanese Powder Mountain','Arctic Glacier','Himalayan Descent','Abandoned Ski Resort','Mountain Highway','Frozen Waterfall Valley','Alpine Village','Volcanic Mountain','Midnight Mountain']
export const weather = ['sunny','sunrise','sunset','overcast','light','heavy','blizzard','night','aurora','fog']
export const modes = {race:'Downhill Grand Prix',mass:'Maximum Mass',derby:'Destruction Derby',speed:'Speed Demon',escape:'Avalanche Escape',golf:'Snowball Golf',king:'King of the Mountain',endless:'Endless Descent',sandbox:'Sandbox',daily:'Daily Mountain'}
export const defaults = {
 mount:0, seed:4827, mode:'race', weather:'sunny', quality:1, length:2300, // quality 0 low to 3 ultra, mount index, length in horizontal m
 slope:1, depth:1, trees:1, obstacles:1, difficulty:1, // all multipliers
 start:0.08, max:90, growth:1, gravity:9.81, resistance:1, destruction:1, opponents:5, wind:1, avalanche:1, powers:1, // frequencies/multipliers 0 disables
 physics:'arcade', assist:true, camera:1, shake:0.3, // physics arcade or sim
 upgrades:[0,0,0,0,0,0,0,0,0], // adhesion compaction integrity steering speed traction heat duration recovery each 0-3
 skin:0, tint:'#88d6ff', volume:0.55, map:true, ghost:true, timeOfDay:'auto'
}
