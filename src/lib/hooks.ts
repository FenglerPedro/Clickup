import { useQuery } from '@tanstack/react-query'
import { supabase } from './supabase'
import { useWs } from './data'
import type { Notification } from './types'

export function useNotifications() {
  const { wsId, me } = useWs()
  return useQuery({
    queryKey: ['t', wsId, 'notifications'],
    queryFn: async () => {
      const { data, error } = await supabase.from('notifications').select('*').eq('workspace_id', wsId).eq('user_id', me.id).order('created_at', { ascending: false }).limit(100)
      if (error) throw error
      return data as Notification[]
    },
  })
}
