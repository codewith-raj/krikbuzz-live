import {test} from 'node:test'
import assert from 'node:assert/strict'
import {deliver,fresh,award,bucket,buckets,overs,rate,required,rebuild,target} from '../shared/cricket.ts'
test('reference over includes both extras',()=>{
 let s=fresh()
 const balls=([1,'wide',4,'no-ball',0,'wicket',2,0] as const).map((outcome,i)=>{const b=deliver(s,outcome,i+1,0);s=b.score;return b})
 assert.equal(balls.length,8)
 assert.deepEqual([s.runs,s.wickets,s.legalBalls,overs(s.legalBalls),rate(s),bucket(s.overRuns)],[9,1,6,'1.0',9,'6-10'])
 assert.deepEqual(rebuild(balls),s)
 assert.equal(balls[0].striker,balls[1].nonStriker)
 assert.equal(target(s)?.over,2)
})
test('buckets and awards',()=>{
 assert.deepEqual([5,6,10,11].map(bucket),['0-5','6-10','6-10','11+'])
 assert.deepEqual(buckets.flatMap(a=>buckets.map(b=>award(a,b))),[10,3,0,3,10,3,0,3,10])
})
test('tie, reset, chase won on wide and all out',()=>{
 const s=fresh(1,{runs:20,wickets:2,legalBalls:30})
 s.legalBalls=29;s.runs=20
 assert.equal(required(s),6)
 const end=deliver(s,0,61,0)
 assert.equal(end.score.result,'Match tied')
 assert.equal(deliver(end.score,1,62,0).cycle,2)
 assert.equal(required(deliver(s,'wide',61,0).score),0)
 assert.ok(deliver({...fresh(),wickets:9},'wicket',10,0).score.ended)
})