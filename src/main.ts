import '@fontsource-variable/big-shoulders'
import '@fontsource-variable/hanken-grotesk'
import './styles/main.css'
import { MathUtils } from 'three'
import { CameraRig, createCameraView } from './app/camera'
import { debugRequested } from './app/debug'
import { createGame } from './app/game'
import { createHud } from './app/hud'
import { createInput } from './app/input'
import { createOpening } from './app/opening'
import { createPage } from './app/page'
import { createShippedPanel } from './app/shipped'
import { createSound } from './app/sound'
import { createSplash } from './app/splash'
import { createStage } from './app/stage'
import { createTourPose, tourAt } from './app/tour'
import { createWorld } from './app/world'
import { boatStart } from './world/layout'

const root = document.documentElement
const canvas = document.getElementById('stage')
const stage = canvas instanceof HTMLCanvasElement ? createStage(canvas) : null
if (stage) root.classList.add('gl')
const page = createPage()

if (stage) {
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const thumb = document.getElementById('thumb')
  if (!thumb) throw new Error('#thumb is missing from index.html')
  const soundButton = document.getElementById('sound')
  if (!(soundButton instanceof HTMLButtonElement)) throw new Error('#sound is missing from index.html')

  const world = createWorld(stage.scene)
  const splash = createSplash(stage.scene)
  const hud = createHud()
  const shipped = createShippedPanel()
  const sound = createSound(soundButton)
  const pose = createTourPose()
  const rig = new CameraRig(stage.camera, reduced)

  const input = createInput(thumb, () => leave())
  const game = createGame(world, hud, input)
  const view = createCameraView(game.drawn)
  let progress = page.progress()
  const opening = createOpening(world, splash, boatStart.x, boatStart.z, reduced || progress > 0.04)

  function leave(): void {
    game.quit()
    shipped.hide()
    root.classList.remove('playing')
  }
  function sail(): void {
    opening.skip()
    shipped.hide()
    game.start()
    root.classList.add('playing')
  }
  page.onHelm(sail)
  document.getElementById('exit')?.addEventListener('click', leave)
  shipped.onAgain(sail)
  shipped.onBack(() => {
    leave()
    page.scrollToEnd()
    progress = 1
  })
  game.onShipped((time, best) => shipped.show(time, best))

  for (const type of ['wheel', 'keydown', 'pointerdown', 'touchstart'] as const) {
    window.addEventListener(type, () => opening.skip(), { passive: true })
  }

  stage.onContextLost(() => {
    root.classList.remove('gl', 'playing')
  })

  stage.onFrame((frame) => {
    const dt = frame.dt
    progress = MathUtils.damp(progress, page.progress(), 4, dt)
    tourAt(progress, pose)
    opening.update(dt, frame.time)
    game.update(dt, pose)
    rig.forward(game.view)

    const { drawn } = game
    world.placeBoat(drawn.x, drawn.z, drawn.heading, drawn.speed, drawn.lean, game.voyage.kind === 'tour' ? opening.bob : 0, frame.time)

    view.mode = game.voyage.kind === 'tour' ? 'tour' : game.voyage.kind === 'shipped' ? 'shipped' : 'sail'
    Object.assign(view.tour, pose.camera)
    view.cardSide = pose.cardSide
    view.stopWeight = pose.stopWeight
    view.intro = opening.camera
    rig.update(dt, frame.time, view)
    sound.update(dt, drawn.x, drawn.z, drawn.speed)

    stage.light(game.day, drawn.x, drawn.z)
    world.setLit(game.lit)
    world.update(frame, stage.camera)
    splash.update(frame)
    if (opening.ready) page.setReady()
  })
  stage.start()

  if (debugRequested()) {
    window.__voyage = {
      get state() {
        return game.voyage
      },
      boat: game.boat,
      target: game.target,
      get day() {
        return game.day
      },
      get fps() {
        return stage.stats().fps
      },
      get drawCalls() {
        return stage.stats().drawCalls
      },
      get pixelRatio() {
        return stage.stats().pixelRatio
      },
      intro: {
        get done() {
          return opening.done
        },
      },
      advance: (seconds) => stage.advance(seconds),
    }
  }
} else {
  root.classList.remove('gl')
}
