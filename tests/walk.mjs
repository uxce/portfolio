import assert from 'node:assert/strict';
import * as T from 'three';
import {walkMap} from '../src/walk.js';

const root=new T.Group();
const wall=new T.Mesh(new T.BoxGeometry(.08,3,6));
wall.position.set(3,1.5,0);
root.add(wall);
const floor=new T.Mesh(new T.BoxGeometry(10,.05,10));
root.add(floor);
const free=walkMap([root]);
assert.ok(free(2,0));
assert.ok(free(0,3));
assert.ok(!free(0,0));
assert.ok(!free(2.9,1));
assert.ok(!free(3,0));
assert.ok(!free(1,5.2));
console.log('PASS walking clearance, walls, floor, vehicle and garage bounds');
