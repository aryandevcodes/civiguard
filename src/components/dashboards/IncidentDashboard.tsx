import React from 'react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Loader2 } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { incidentsService } from '@/services/apiService';
import { mapIncidentFromBackend } from '@/utils/dataMappers';
      

const IncidentDashboard: React.FC = () => {
  const { data: incidents = [], isLoading, error } = useQuery({
    queryKey: ['incidents', 'dashboard', 'all'],
    queryFn: async () => {
      const response = await incidentsService.getAll();
      console.log('[IncidentDashboard] Incidents response:', response);
      // Extract content array from pagination response
      const arr = response.data?.data?.content || response.data?.content || response.data || [];
      console.log('[IncidentDashboard] Extracted incidents array:', arr);
      
      // Ensure arr is actually an array
      if (!Array.isArray(arr)) {
        console.error('[IncidentDashboard] Expected array but got:', typeof arr, arr);
        return [];
      }
      
      return arr.map((incident: any) => mapIncidentFromBackend(incident));
    }
  });

  if (isLoading) {
    return (
      <Card className="my-6">
        <CardHeader>
          <CardTitle>Incidents Dashboard</CardTitle>
          <CardDescription>Loading all incidents...</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex justify-center items-center py-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
          </div>
        </CardContent>
      </Card>
    );
  }
  if (error) {
    return (
      <Card className="my-6">
        <CardHeader>
          <CardTitle>Incidents Dashboard</CardTitle>
          <CardDescription>Failed to load incidents.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center text-destructive py-8">
            Error loading incidents: {error instanceof Error ? error.message : 'Unknown error'}
          </div>
        </CardContent>
      </Card>
    );
  }
  if (!incidents.length) {
    return (
      <Card className="my-6">
        <CardHeader>
          <CardTitle>Incidents Dashboard</CardTitle>
          <CardDescription>No incidents found.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center text-muted-foreground py-8">No incidents in the system.</div>
        </CardContent>
      </Card>
    );
  }

  return (
    <Card className="my-6">
      <CardHeader>
        <CardTitle>Incidents Dashboard</CardTitle>
        <CardDescription>All reported incidents in the system</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="max-h-96 overflow-y-auto">
          <ul className="divide-y divide-muted">
            {incidents.map((incident: any) => (
              <li key={incident.id} className="py-4">
                <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2">
                  <div className="flex-1">
                    <div className="font-semibold text-lg">{incident.title}</div>
                    <div className="text-sm text-muted-foreground">{incident.description}</div>
                    <div className="text-xs text-muted-foreground mt-1">
                      <span>Status: {incident.status || 'N/A'}</span> | <span>Type: {incident.type || 'N/A'}</span> | <span>Date: {incident.reportedAt ? new Date(incident.reportedAt).toLocaleString() : 'N/A'}</span>
                    </div>
                  </div>
                  <div className="flex flex-col gap-2 min-w-[120px]">
                    <div className="bg-blue-100 text-blue-800 px-3 py-1 rounded-full text-xs font-medium text-center">
                      {incident.type || 'Incident'}
                    </div>
                    <div className={`px-3 py-1 rounded-full text-xs font-medium text-center ${
                      incident.status === 'resolved' ? 'bg-green-100 text-green-800' :
                      incident.status === 'reported' ? 'bg-yellow-100 text-yellow-800' :
                      incident.status === 'investigating' ? 'bg-orange-100 text-orange-800' :
                      incident.status === 'in-progress' ? 'bg-blue-100 text-blue-800' :
                      'bg-gray-100 text-gray-800'
                    }`}>
                      {incident.status || 'Pending'}
                    </div>
                  </div>
                  {/* {incident.images && incident.images.length > 0 && (
                    <div className="flex flex-wrap gap-2 mt-2 md:mt-0">
                      {incident.images.map((img: string, idx: number) => (
                        <img key={idx} src={img} alt="Incident" className="w-16 h-16 object-cover rounded-md border" />
                      ))}
                    </div>
                  )} */}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </CardContent>
    </Card>
  );
};

export default IncidentDashboard;
