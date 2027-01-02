import { useEffect } from 'react'
import type * as T from 'three'
import { getRobotPaint, watchRobotPaint } from '../../../shared/robot/paintStore'
import { ROBOT_SLOTS, type RobotSlot } from '../../../shared/robot/robotParts'
import { getRobotData, watchRobotData } from '../../../shared/robot/robotStore'
import { fromDataUrl, texture } from '../paint/picture'
import type { RobotWorkshop } from '../props/robotWorkshop'

/** The paint from the booth, on the robot in the room. */
export function useRobotPaint(workshop: RobotWorkshop, invalidate: () => void): void {
  useEffect(() => {
    let maps: Partial<Record<RobotSlot, T.Texture>> = {}, shown: unknown, turn = 0
    const free = (old: typeof maps) => { for (const map of Object.values(old)) map.dispose() }
    const put = (next: typeof maps) => {
      const old = maps
      maps = next
      workshop.paint(maps, getRobotData().robot?.finish ?? 'satin')
      free(old)
      invalidate()
    }
    const show = () => {
      const { robot } = getRobotData(), paint = getRobotPaint(robot?.builtAt)
      if (paint === shown) {
        // The same pictures; the finish may be another.
        workshop.paint(maps, robot?.finish ?? 'satin')
        invalidate()
        return
      }
      shown = paint
      const mine = ++turn
      if (!paint) {
        put({})
        return
      }
      void Promise.all(ROBOT_SLOTS.map(async slot => {
        const url = paint.parts[slot], picture = url ? await fromDataUrl(url).catch(() => null) : null
        return [slot, picture] as const
      })).then(pictures => {
        // Another came while these were being read.
        if (mine === turn) put(Object.fromEntries(pictures.flatMap(([slot, picture]) => (picture ? [[slot, texture(picture)]] : []))))
      })
    }
    show()
    const unwatch = [watchRobotData(show), watchRobotPaint(show)]
    return () => {
      turn += 1
      for (const stop of unwatch) stop()
      workshop.paint({}, 'satin')
      free(maps)
    }
  }, [workshop, invalidate])
}
