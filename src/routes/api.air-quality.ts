import { createFileRoute } from '@tanstack/react-router'
import { airHeaders, getAirQuality } from '../air.server.ts'
import { cities, isCity } from '../domain.ts'

export const Route = createFileRoute('/api/air-quality')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const city = new URL(request.url).searchParams.get('city')
        if (!isCity(city)) return Response.json({ error: 'Select a supported city.' }, { status: 400, headers: airHeaders })
        const result = await getAirQuality(cities[city], cities[city].name)
        return Response.json(result, { headers: airHeaders })
      },
    },
  },
})
