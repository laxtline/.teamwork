'use client'

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/Card'

interface WorkloadChartProps {
  data: { user: string; tasks: number; points: number }[]
}

export function WorkloadChart({ data }: WorkloadChartProps) {
  if (!data || data.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Workload Distribution</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="h-64 flex items-center justify-center text-surface-500">
            No workload data available
          </div>
        </CardContent>
      </Card>
    )
  }

  const axisTick = { fill: '#a1a1aa', fontSize: 12 }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Workload Distribution</CardTitle>
      </CardHeader>
      <CardContent>
        <ResponsiveContainer width="100%" height={300}>
          <BarChart data={data} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#3f3f46" strokeOpacity={0.4} />
            <XAxis type="number" tick={axisTick} allowDecimals={false} />
            <YAxis dataKey="user" type="category" width={110} tick={axisTick} />
            <Tooltip
              contentStyle={{
                backgroundColor: '#18181b',
                border: '1px solid #3f3f46',
                borderRadius: '8px',
                color: '#fafafa',
              }}
              labelStyle={{ color: '#fafafa' }}
              itemStyle={{ color: '#e4e4e7' }}
            />
            <Legend wrapperStyle={{ fontSize: 12, color: '#a1a1aa' }} />
            <Bar dataKey="tasks" name="Tasks" fill="#0ea5e9" radius={[0, 4, 4, 0]} maxBarSize={18} />
            <Bar dataKey="points" name="Story Points" fill="#8b5cf6" radius={[0, 4, 4, 0]} maxBarSize={18} />
          </BarChart>
        </ResponsiveContainer>
      </CardContent>
    </Card>
  )
}
