/* The home page: the feature strips and the scheduler's running graph.
   Each section runs in its own function, so a var one declares is not
   another's: the clips and the graph both keep a current and an onScreen. */
;(function () {
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

  // ── Feature strips ─────────────────────────────────────────────────────
  // Nine strips, one open. The clips come from the demo's own build
  // (demo/record.mjs) and live beside it, so this only ever asks for
  // <demo>/scenes/<id>.webm|mp4|webp.
  //
  // The origin and the scenes are constants here rather than attributes read
  // back off the page: a URL assembled from DOM text is what CodeQL reports as
  // text reinterpreted as HTML. scripts/check-website-scenes.mjs holds this
  // table to the strips' data-scene order and to demo/scenes/, so the three
  // cannot drift apart.
  //
  // Only the open strip's clip plays, and only while it is on screen. Reduced
  // motion plays nothing: the poster and the points still change, and the demo
  // link is the way to see it move.
  ;(function () {
    // aislop-ignore-next-line ai-slop/hardcoded-url -- the demo site's canonical address, see AGENTS.md
    var DEMO = 'https://konnekt-demo.pages.dev'
    var SCENES = [
      { id: 'dashboard', tile: '' },
      { id: 'console', tile: 'console' },
      { id: 'players', tile: 'players' },
      { id: 'performance', tile: 'performance' },
      { id: 'worlds', tile: 'worlds' },
      { id: 'backups', tile: 'backups' },
      { id: 'config', tile: 'server-config' },
      { id: 'mods', tile: 'mods' },
      { id: 'servers', tile: '' },
    ]
    // How long a closing panel stays under the opening one: its fade-out in
    // home.css.
    var CLOSE_MS = 220

    var archive = document.querySelector('.archive')
    var strips = archive ? [].slice.call(archive.querySelectorAll('.strip')) : []
    var demoLink = document.getElementById('demo-link')

    // A strip count that is not the table's means the page and this script have
    // drifted; the check would have said so, but nothing below may guess.
    if (strips.length === SCENES.length) {
      var current = Math.max(
        0,
        strips.findIndex(function (s) {
          return s.classList.contains('is-open')
        }),
      )
      var onScreen = false
      var closeTimer = 0

      var videoOf = function (i) {
        return strips[i].querySelector('video')
      }

      var load = function (i) {
        var video = videoOf(i)
        if (!video || video.getAttribute('poster')) return
        var scene = SCENES[i]
        video.poster = DEMO + '/scenes/' + scene.id + '.webp'
        ;[
          ['webm', 'video/webm'],
          ['mp4', 'video/mp4'],
        ].forEach(function (kind) {
          var source = document.createElement('source')
          source.src = DEMO + '/scenes/' + scene.id + '.' + kind[0]
          source.type = kind[1]
          video.appendChild(source)
        })
        video.preload = 'metadata'
        video.load()
      }

      // A play the browser refuses is tried again rather than left on the
      // poster: once the clip can play, for a request cut short by loading, and
      // at the reader's next press or key, for one refused for want of a user
      // gesture (Safari in Low Power Mode, a browser set to block autoplay).
      // Before this, only a press on a strip tried again.
      var retryArmed = false
      var retryOnGesture = function () {
        if (retryArmed) return
        retryArmed = true
        var again = function () {
          retryArmed = false
          ;['pointerdown', 'keydown', 'touchend'].forEach(function (type) {
            document.removeEventListener(type, again, true)
          })
          play()
        }
        ;['pointerdown', 'keydown', 'touchend'].forEach(function (type) {
          document.addEventListener(type, again, true)
        })
      }

      var play = function () {
        var video = videoOf(current)
        if (!onScreen || reduceMotion || !video || typeof video.play !== 'function') return
        if (!video.paused) return
        var p = video.play()
        if (p && p.catch) {
          p.catch(function (err) {
            if (videoOf(current) !== video || !onScreen) return
            if (err && err.name === 'NotAllowedError') retryOnGesture()
            else if (video.readyState < 3 && !video.error) {
              video.addEventListener('canplay', play, { once: true })
            }
            /* Otherwise the clip is unreachable, and the poster stays. */
          })
        }
      }

      var open = function (i) {
        if (i === current) return
        var prev = current
        current = i
        var prevVideo = videoOf(prev)
        if (prevVideo && prevVideo.pause) prevVideo.pause()

        window.clearTimeout(closeTimer)
        strips.forEach(function (s) {
          s.classList.remove('is-closing')
        })
        strips[prev].classList.add('is-closing')
        closeTimer = window.setTimeout(function () {
          strips[prev].classList.remove('is-closing')
        }, CLOSE_MS)

        strips.forEach(function (s, k) {
          var on = k === current
          s.classList.toggle('is-open', on)
          s.querySelector('.strip-btn').setAttribute('aria-expanded', on ? 'true' : 'false')
        })
        if (demoLink) {
          var tile = SCENES[current].tile
          demoLink.href = DEMO + '/' + (tile ? '?tile=' + tile : '')
        }
        load(current)
        play()
        // On a phone the pressed button gives way to its panel, so focus goes to
        // what it opened. Beside the list it stays on the button.
        var btn = strips[current].querySelector('.strip-btn')
        if (!btn.offsetParent) strips[current].querySelector('h3').focus({ preventScroll: true })
      }

      strips.forEach(function (strip, i) {
        strip.querySelector('.strip-btn').addEventListener('click', function () {
          open(i)
        })
      })

      // On screen means half the open clip is, rather than a share of the whole
      // archive: on a phone the strips stack into a column taller than the
      // screen, and a share of that can be out of reach while the clip is in
      // full view. Every clip is observed; only the open one's entry counts, and
      // a strip that opens off screen starts when it scrolls in.
      if ('IntersectionObserver' in window) {
        var seen = []
        var observer = new IntersectionObserver(
          function (entries) {
            entries.forEach(function (entry) {
              seen[strips.indexOf(entry.target.closest('.strip'))] = entry.isIntersecting
            })
            var visible = !!seen[current]
            if (visible === onScreen) return
            onScreen = visible
            var video = videoOf(current)
            if (visible) play()
            else if (video && video.pause) video.pause()
          },
          { threshold: 0.5 },
        )
        strips.forEach(function (s, i) {
          var video = videoOf(i)
          if (video) observer.observe(video)
        })
      } else {
        onScreen = true
        play()
      }

      // A tab brought back to the front resumes the clip a browser paused
      // behind it.
      document.addEventListener('visibilitychange', function () {
        if (!document.hidden) play()
      })
    }
  })()

  // ── Hero orbit ─────────────────────────────────────────────────────────
  // Each world travels its ring on the rings' period (home.css .orbit). A
  // label that is rotated, or drawn between device pixels, is resampled and
  // reads soft, so a world only ever moves by a translate rounded to the
  // device pixel grid, written only when that rounding changes.
  var ORBIT_MS = 160000
  var CX = 210
  var CY = 205
  var art = document.querySelector('.hero-art')
  var worlds = art ? [].slice.call(art.querySelectorAll('.world')) : []

  if (worlds.length && !reduceMotion) {
    var starts = worlds.map(function (world) {
      var m = world.transform.baseVal.consolidate().matrix
      return { x: m.e - CX, y: m.f - CY, last: '' }
    })
    var orbitFrame = 0

    var drawOrbit = function (now) {
      orbitFrame = requestAnimationFrame(drawOrbit)
      var ctm = art.getScreenCTM()
      if (!ctm) return
      var dpr = window.devicePixelRatio || 1
      var snap = function (v, scale, offset) {
        return (Math.round((v * scale + offset) * dpr) / dpr - offset) / scale
      }
      var turn = ((now % ORBIT_MS) / ORBIT_MS) * 2 * Math.PI
      var cos = Math.cos(turn)
      var sin = Math.sin(turn)
      worlds.forEach(function (world, i) {
        var s = starts[i]
        var x = snap(CX + s.x * cos - s.y * sin, ctm.a, ctm.e)
        var y = snap(CY + s.x * sin + s.y * cos, ctm.d, ctm.f)
        var t = 'translate(' + x + ' ' + y + ')'
        if (t === s.last) return
        s.last = t
        world.setAttribute('transform', t)
      })
    }

    var runOrbit = function (on) {
      cancelAnimationFrame(orbitFrame)
      if (on) orbitFrame = requestAnimationFrame(drawOrbit)
    }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        runOrbit(entries[0].isIntersecting)
      }).observe(art)
    } else {
      runOrbit(true)
    }
  }

  // ── Scheduler graphs ───────────────────────────────────────────────────
  // Five example graphs take turns. A page load starts on a random one, never
  // the one the last load started on, then steps through the rest in order.
  // In the shown graph the trigger lights, then its wire, then the next block,
  // one step every STEP_MS. A Read Attribute lights a step before its
  // Condition, and at a fork the run takes one lane, picked at random. The
  // graph holds lit for HOLD_STEPS, then the next one fades in.
  // Under reduced motion the graph is drawn lit and still, and only the names
  // below it change it.
  ;(function () {
    var STEP_MS = 900
    var HOLD_STEPS = 3
    var LAST_KEY = 'konnekt.flow.last'
    var flowBox = document.getElementById('flows')
    var picks = document.getElementById('flow-picks')
    if (!flowBox || !picks) return
    var flows = [].slice.call(flowBox.querySelectorAll('.flow'))
    if (!flows.length) return

    // Steps for one run: an array of steps, each the elements lit together.
    var stepsFor = function (flow) {
      var steps = []
      var walk = function (parts) {
        parts.forEach(function (el) {
          if (el.classList.contains('pair')) {
            var feed = el.querySelector('.feed')
            steps.push([].slice.call(feed.children))
            steps.push([el.querySelector(':scope > .node')])
          } else if (el.classList.contains('lanes')) {
            var lanes = [].slice.call(el.children)
            var lane = lanes[Math.floor(Math.random() * lanes.length)]
            var inLane = [].slice.call(lane.children)
            steps.push([lane, inLane[0]])
            walk(inLane.slice(1))
          } else {
            steps.push([el])
          }
        })
      }
      walk([].slice.call(flow.children))
      return steps
    }

    // Storage can be blocked or full. The cost is only that the next load may
    // start on this load's graph, so a failure answers NaN or false and the page
    // carries on.
    var readLast = function () {
      try {
        return parseInt(window.localStorage.getItem(LAST_KEY), 10)
      } catch {
        return NaN
      }
    }

    var writeLast = function (i) {
      try {
        window.localStorage.setItem(LAST_KEY, String(i))
        return true
      } catch {
        return false
      }
    }

    var start = Math.floor(Math.random() * flows.length)
    if (flows.length > 1 && start === readLast()) start = (start + 1) % flows.length
    writeLast(start)

    var buttons = flows.map(function (flow, i) {
      var btn = document.createElement('button')
      btn.type = 'button'
      btn.className = 'flow-pick'
      btn.textContent = flow.getAttribute('data-name')
      btn.addEventListener('click', function () {
        show(i)
        restart()
      })
      picks.appendChild(btn)
      return btn
    })
    picks.hidden = false

    var current = -1
    var steps = []
    var step = 0
    var timer = 0
    var onScreen = false

    var clearLit = function (flow) {
      ;[].forEach.call(flow.querySelectorAll('.is-lit'), function (el) {
        el.classList.remove('is-lit')
      })
    }

    var show = function (i) {
      current = i
      flows.forEach(function (flow, k) {
        var on = k === i
        flow.classList.toggle('is-shown', on)
        if (on) flow.removeAttribute('aria-hidden')
        else flow.setAttribute('aria-hidden', 'true')
        buttons[k].setAttribute('aria-pressed', on ? 'true' : 'false')
      })
      clearLit(flows[i])
      steps = stepsFor(flows[i])
      step = 0
      if (reduceMotion) {
        steps.forEach(function (els) {
          els.forEach(function (el) {
            el.classList.add('is-lit')
          })
        })
      }
    }

    var tick = function () {
      if (step < steps.length) {
        steps[step].forEach(function (el) {
          el.classList.add('is-lit')
        })
      }
      step += 1
      if (step >= steps.length + HOLD_STEPS) show((current + 1) % flows.length)
    }

    var restart = function () {
      window.clearInterval(timer)
      timer = onScreen && !reduceMotion ? window.setInterval(tick, STEP_MS) : 0
    }

    show(start)

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (entries) {
        onScreen = entries[0].isIntersecting
        restart()
      }).observe(flowBox)
    } else {
      onScreen = true
      restart()
    }
  })()
})()
