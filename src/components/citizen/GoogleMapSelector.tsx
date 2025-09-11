import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Button } from "@/components/ui/button";
import { Loader2, MapPin, AlertCircle } from 'lucide-react';
import { toast } from '@/components/ui/sonner';

interface MapSelectorProps {
  onLocationSelect: (address: string, coordinates: { lat: number; lng: number }) => void;
  initialCoordinates?: { lat: number; lng: number };
  provider?: string;
}

const GOOGLE_MAPS_API_KEY = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
// Default to New Delhi, India - more central location
const defaultCoordinates = { lat: 28.6139, lng: 77.2090 };

const GoogleMapSelector: React.FC<MapSelectorProps> = ({ onLocationSelect, initialCoordinates, provider = 'google' }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<google.maps.Map | null>(null);
  const markerInstance = useRef<google.maps.Marker | null>(null);
  
  const [coordinates, setCoordinates] = useState(initialCoordinates || defaultCoordinates);
  const [mapLoaded, setMapLoaded] = useState(false);
  const [mapError, setMapError] = useState<string | null>(null);
  const [isGettingLocation, setIsGettingLocation] = useState(false);
  const [hasAutoDetected, setHasAutoDetected] = useState(false);

  // Check if Google Maps API is loaded
  const isGoogleMapsLoaded = () => {
    return !!(window.google && window.google.maps && window.google.maps.Map);
  };

  // Wait for Google Maps API to be loaded
  const waitForGoogleMaps = (): Promise<void> => {
    return new Promise((resolve, reject) => {
      if (isGoogleMapsLoaded()) {
        resolve();
        return;
      }

      const checkInterval = setInterval(() => {
        if (isGoogleMapsLoaded()) {
          clearInterval(checkInterval);
          resolve();
        }
      }, 100);

      // Timeout after 10 seconds
      setTimeout(() => {
        clearInterval(checkInterval);
        reject(new Error('Google Maps API failed to load'));
      }, 10000);
    });
  };

  // Get precise address from coordinates using Google Geocoding API
  const getAddressFromCoordinates = useCallback(async (lat: number, lng: number) => {
    try {
      // Try multiple geocoding approaches for better accuracy
      const requests = [
        // First try: Get the most specific address
        fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_MAPS_API_KEY}&result_type=street_address|premise|subpremise`),
        // Second try: Get any address including neighborhood
        fetch(`https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${GOOGLE_MAPS_API_KEY}&result_type=street_address|premise|subpremise|neighborhood|sublocality`)
      ];
      
      // Try the first request (most specific)
      let response = await requests[0];
      let data = await response.json();
      
      console.log('Geocoding response:', data);
      
      let address = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      let addressComponents = null;
      
      // If first request doesn't give good results, try the second
      if (data.status === 'OK' && data.results && data.results.length > 0) {
        const result = data.results[0];
        address = result.formatted_address;
        addressComponents = result.address_components;
      } else {
        // Try second request with more lenient result types
        response = await requests[1];
        data = await response.json();
        
        if (data.status === 'OK' && data.results && data.results.length > 0) {
          const result = data.results[0];
          address = result.formatted_address;
          addressComponents = result.address_components;
        }
      }
      
      // Log for debugging
      console.log('Final geocoded address:', address);
      console.log('Coordinates used:', { lat, lng });
      console.log('Address components:', addressComponents);
      
      onLocationSelect(address, { lat, lng });
      return address;
    } catch (err) {
      console.error('Geocoding error:', err);
      const fallback = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
      onLocationSelect(fallback, { lat, lng });
      return fallback;
    }
  }, [onLocationSelect]);

  // Get user's current location with high accuracy
  const getCurrentLocation = useCallback((): Promise<{ lat: number; lng: number }> => {
    return new Promise((resolve, reject) => {
      if (!navigator.geolocation) {
        reject(new Error('Geolocation is not supported by this browser'));
        return;
      }

      const options: PositionOptions = {
        enableHighAccuracy: true,
        timeout: 20000, // Increased timeout for better accuracy
        maximumAge: 30000 // Reduced cache time for more current location
      };

      // Try to get high accuracy location first
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const { latitude: lat, longitude: lng, accuracy } = position.coords;
          console.log('High accuracy location obtained:', { 
            lat, 
            lng, 
            accuracy,
            timestamp: new Date(position.timestamp).toISOString()
          });
          
          // If accuracy is poor (>100m), try to get a better reading
          if (accuracy > 100) {
            console.log('Location accuracy is poor, trying again...');
            // Try once more with longer timeout
            navigator.geolocation.getCurrentPosition(
              (betterPosition) => {
                const { latitude: betterLat, longitude: betterLng } = betterPosition.coords;
                console.log('Second attempt location:', { 
                  lat: betterLat, 
                  lng: betterLng, 
                  accuracy: betterPosition.coords.accuracy 
                });
                resolve({ lat: betterLat, lng: betterLng });
              },
              () => {
                // If second attempt fails, use the first result
                resolve({ lat, lng });
              },
              { ...options, timeout: 30000 }
            );
          } else {
            resolve({ lat, lng });
          }
        },
        (error) => {
          let errorMessage = 'Unable to retrieve your location';
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = 'Location access denied. Please enable location permissions and try again.';
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = 'Location information is unavailable. Please check your GPS settings and try again.';
              break;
            case error.TIMEOUT:
              errorMessage = 'Location request timed out. Please try again or check your connection.';
              break;
          }
          console.error('Geolocation error:', { error, code: error.code, message: error.message });
          reject(new Error(errorMessage));
        },
        options
      );
    });
  }, []);

  // Initialize the map
  const initializeMap = useCallback(async () => {
    if (!mapRef.current || mapLoaded) return;

    try {
      console.log('Waiting for Google Maps API...');
      await waitForGoogleMaps();
      
      if (!GOOGLE_MAPS_API_KEY) {
        throw new Error('Google Maps API key is missing');
      }

      console.log('Initializing Google Map...');
      
      // Create map
      mapInstance.current = new google.maps.Map(mapRef.current, {
        center: coordinates,
        zoom: 15,
        mapTypeId: 'roadmap',
        mapId: import.meta.env.VITE_GOOGLE_MAPS_MAP_ID,
        streetViewControl: false,
        mapTypeControl: true,
        fullscreenControl: false,
        zoomControl: true,
        gestureHandling: 'cooperative',
      });

      // Create marker
      markerInstance.current = new google.maps.Marker({
        position: coordinates,
        map: mapInstance.current,
        draggable: true,
        title: 'Drag me to select location',
      });

      // Handle marker drag
      markerInstance.current.addListener('dragend', () => {
        if (markerInstance.current) {
          const position = markerInstance.current.getPosition();
          if (position) {
            const lat = position.lat();
            const lng = position.lng();
            setCoordinates({ lat, lng });
            getAddressFromCoordinates(lat, lng);
          }
        }
      });

      // Handle map click
      mapInstance.current.addListener('click', (e: google.maps.MapMouseEvent) => {
        if (e.latLng && markerInstance.current) {
          const lat = e.latLng.lat();
          const lng = e.latLng.lng();
          markerInstance.current.setPosition({ lat, lng });
          setCoordinates({ lat, lng });
          getAddressFromCoordinates(lat, lng);
        }
      });

      setMapLoaded(true);
      console.log('Google Map initialized successfully');

      // Auto-detect location if not already done and no initial coordinates provided
      if (!hasAutoDetected && !initialCoordinates) {
        setTimeout(() => {
          handleGetCurrentLocation();
        }, 1000);
      }

    } catch (error) {
      console.error('Map initialization error:', error);
      setMapError((error as Error).message || 'Failed to initialize Google Maps');
    }
  }, [coordinates, mapLoaded, getAddressFromCoordinates, hasAutoDetected, initialCoordinates]);

  // Handle manual location detection button click
  const handleGetCurrentLocation = useCallback(async () => {
    if (isGettingLocation) return;

    setIsGettingLocation(true);
    try {
      const currentPos = await getCurrentLocation();
      setCoordinates(currentPos);
      setHasAutoDetected(true);

      // Update map and marker
      if (mapInstance.current && markerInstance.current) {
        mapInstance.current.setCenter(currentPos);
        mapInstance.current.setZoom(19); // Higher zoom for more precise location
        markerInstance.current.setPosition(currentPos);
      }

      // Get address
      const address = await getAddressFromCoordinates(currentPos.lat, currentPos.lng);
      toast.success('Precise location detected!', {
        description: `Location found: ${address.substring(0, 50)}${address.length > 50 ? '...' : ''}`
      });

    } catch (error) {
      console.error('Error getting current location:', error);
      toast.error('Location Detection Failed', {
        description: (error as Error).message
      });
    } finally {
      setIsGettingLocation(false);
    }
  }, [isGettingLocation, getCurrentLocation, getAddressFromCoordinates]);

  // Initialize map when component mounts
  useEffect(() => {
    if (provider === 'google') {
      initializeMap();
    }
  }, [initializeMap, provider]);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      if (markerInstance.current) {
        markerInstance.current.setMap(null);
      }
      mapInstance.current = null;
    };
  }, []);

  if (provider !== 'google') {
    return null;
  }

  return (
    <div className="relative space-y-4">
      {mapError && (
        <div className="p-4 border border-red-200 rounded-lg bg-red-50 flex items-start gap-2">
          <AlertCircle className="h-5 w-5 text-red-500 shrink-0 mt-0.5" />
          <div>
            <p className="text-red-800 font-medium">Map Error</p>
            <p className="text-red-600 text-sm mt-1">{mapError}</p>
          </div>
        </div>
      )}

      <div
        ref={mapRef}
        className="w-full h-[400px] rounded-lg border border-gray-300 overflow-hidden"
        style={{ minHeight: '400px' }}
      />

      <div className="flex flex-col sm:flex-row items-start gap-3">
        <Button 
          type="button" 
          variant="outline" 
          onClick={handleGetCurrentLocation}
          disabled={isGettingLocation || !mapLoaded}
          className="w-full sm:w-auto flex items-center gap-2"
        >
          {isGettingLocation ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Detecting Precise Location...
            </>
          ) : (
            <>
              <MapPin className="h-4 w-4" />
              Get My Exact Location
            </>
          )}
        </Button>
        
        <div className="text-sm text-muted-foreground flex-1">
          {coordinates && (
            <div className="space-y-1">
              <div>
                <strong>Coordinates:</strong> {coordinates.lat.toFixed(6)}, {coordinates.lng.toFixed(6)}
              </div>
              <div className="text-xs text-blue-600">
                💡 <strong>Tip:</strong> Click/drag the marker on the map to fine-tune your location
              </div>
            </div>
          )}
        </div>
      </div>

      {!mapLoaded && !mapError && (
        <div className="absolute inset-0 bg-gray-100 rounded-lg flex items-center justify-center">
          <div className="text-center">
            <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2 text-blue-500" />
            <p className="text-gray-600">Loading map...</p>
          </div>
        </div>
      )}
    </div>
  );
};

export default GoogleMapSelector;