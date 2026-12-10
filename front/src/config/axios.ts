import axios from 'axios'

const api = axios.create()

api.interceptors.request.use(
  (response) => response,
  (error) => {
    console.error('API request error:', error)
    return Promise.reject(error)
  },
)

export default api
