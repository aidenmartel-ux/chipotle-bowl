import { describe, expect, it } from 'vitest'
import * as THREE from 'three'
import { MobVisuals } from '../src/render/MobVisuals'
import type { Mob } from '../src/entities/MobSystem'

describe('mob silhouettes', () => {
  it('builds a recognizable sheep with four legs and facial features without growing on repeated updates', () => {
    const scene = new THREE.Scene()
    const visuals = new MobVisuals(scene)
    const sheep: Mob = { id: 'sheep', kind: 'sheep', x: 2, y: 18, z: 3, health: 5, phase: 0, attackDelay: 0,
      heading: 0, desiredHeading: 0, turnTime: 3 }
    visuals.update([sheep])
    const group = scene.children[0] as THREE.Group
    expect(group.name).toBe('sheep')
    for (const part of ['wool-body', 'face', 'muzzle', 'nose', 'forelock', 'ears', 'eyes', 'pupils']) {
      expect(group.getObjectByName(part)).toBeDefined()
    }
    expect((group.getObjectByName('legs') as THREE.InstancedMesh).count).toBe(4)
    expect((group.getObjectByName('hooves') as THREE.InstancedMesh).count).toBe(4)
    expect((group.getObjectByName('eyes') as THREE.InstancedMesh).count).toBe(2)
    sheep.moving = true
    sheep.phase = 0.2
    visuals.update([sheep])
    const legs = group.getObjectByName('legs') as THREE.InstancedMesh
    const walking = new THREE.Matrix4()
    legs.getMatrixAt(0, walking)
    sheep.moving = false
    visuals.update([sheep])
    const resting = new THREE.Matrix4()
    legs.getMatrixAt(0, resting)
    expect(walking.equals(resting)).toBe(false)
    visuals.update([sheep])
    expect(scene.children).toEqual([group])
    visuals.update([])
    expect(scene.children).toHaveLength(0)
    visuals.dispose()
  })

  it('reacts to damage and releases a defeated visual after a short animation', () => {
    const scene = new THREE.Scene()
    const visuals = new MobVisuals(scene)
    const sheep: Mob = { id: 'hit-sheep', kind: 'sheep', x: 2, y: 18, z: 3, health: 1, phase: 0,
      attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 3, hurtTime: 0.2 }
    visuals.update([sheep])
    const group = scene.children[0] as THREE.Group
    expect(group.scale.x).not.toBe(1)
    visuals.defeat(sheep)
    visuals.update([], 0.1)
    expect(scene.children).toContain(group)
    expect(group.scale.y).toBeLessThan(1)
    visuals.update([], 0.3)
    expect(scene.children).toHaveLength(0)
    visuals.dispose()
  })

  it('renders a distinct chicken with a pecking head and animated wings', () => {
    const scene = new THREE.Scene()
    const visuals = new MobVisuals(scene)
    const chicken: Mob = { id: 'chicken', kind: 'chicken', x: 1, y: 18, z: 2, health: 3, phase: 0.4,
      attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 3, moving: true }
    visuals.update([chicken])
    const group = scene.getObjectByName('chicken') as THREE.Group
    expect(group.getObjectByName('chicken-body')).toBeDefined()
    for (const part of ['chicken-head', 'beak', 'comb', 'wattle', 'left-wing', 'right-wing', 'feet'])
      expect(group.getObjectByName(part)).toBeDefined()
    const eye = new THREE.Matrix4()
    const eyes = group.getObjectByName('eyes') as THREE.InstancedMesh
    eyes.getMatrixAt(0, eye)
    expect(eye.elements[14]).toBeLessThan(-0.2) // The face ends at -0.2; eyes must remain visible.
    expect(group.getObjectByName('left-wing')!.rotation.z).not.toBe(0)
    chicken.moving = false
    visuals.update([chicken])
    expect(group.getObjectByName('chicken-head')!.rotation.x).toBeGreaterThan(0)
    visuals.update([])
    expect(scene.getObjectByName('chicken')).toBeUndefined()
    visuals.dispose()
  })

  it('renders a distinct cow with four legs, a face, horns, and grazing motion', () => {
    const scene = new THREE.Scene()
    const visuals = new MobVisuals(scene)
    const cow: Mob = { id: 'cow', kind: 'cow', x: 1, y: 18, z: 2, health: 7, phase: 1,
      attackDelay: 0, heading: 0, desiredHeading: 0, turnTime: 3, moving: false }
    visuals.update([cow])
    const group = scene.getObjectByName('cow') as THREE.Group
    for (const part of ['cow-body', 'cow-head', 'muzzle', 'nostrils', 'eyes', 'horns', 'cow-legs', 'cow-hooves', 'tail'])
      expect(group.getObjectByName(part)).toBeDefined()
    expect((group.getObjectByName('cow-legs') as THREE.InstancedMesh).count).toBe(4)
    expect(group.getObjectByName('cow-head')!.rotation.x).toBeGreaterThan(0)
    cow.moving = true
    visuals.update([cow])
    expect(group.getObjectByName('cow-head')!.rotation.x).toBe(0)
    visuals.update([])
    expect(scene.getObjectByName('cow')).toBeUndefined()
    visuals.dispose()
  })
})
