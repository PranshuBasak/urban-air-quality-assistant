import { createFileRoute } from '@tanstack/react-router'
import { airHeaders, getAirQuality, roundLocation } from '../air.server.ts'

export const Route = createFileRoute('/api/air-quality/nearby')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (request.headers.get('sec-fetch-site') === 'cross-site') {
          return Response.json({ error: 'Request must come from ClearDay.' }, { status: 403, headers: airHeaders })
        }
        const json = request.headers.get('content-type')?.split(';', 1)[0] === 'application/json'
        const length = Number(request.headers.get('content-length'))
        const point = json && length <= 512 ? roundLocation(await request.json().catch(() => null)) : null
        if (!point) return Response.json({ error: 'Approximate coordinates are required.' }, { status: 400, headers: airHeaders })
        return Response.json(await getAirQuality(point, 'Near you'), { headers: airHeaders })
      },
    },
  },
})
