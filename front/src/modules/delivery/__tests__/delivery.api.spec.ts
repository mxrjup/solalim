import { expect, it, vi } from 'vitest'
import api from '@/config/axios'
import { deliveryApi } from '../services/delivery.api'

it('asks for the own deliveries only when told to (P1)', async () => {
  const get = vi.spyOn(api, 'get').mockResolvedValue({ data: {} })
  await deliveryApi.list(2, ['OPEN', 'FROZEN'], 1, true)
  expect(get).toHaveBeenLastCalledWith('/network/2/delivery', {
    params: { state: 'OPEN,FROZEN', page: 1, scope: 'mine' },
  })
  // Undefined: axios leaves the parameter out, the API knows only « mine ».
  await deliveryApi.list(2, ['OPEN'])
  expect(get).toHaveBeenLastCalledWith('/network/2/delivery', {
    params: { state: 'OPEN', page: 1, scope: undefined },
  })
})
