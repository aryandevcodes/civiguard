import React, { useState, useCallback, useEffect } from 'react';
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as z from "zod";
import { 
  Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage 
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { 
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue 
} from "@/components/ui/select";
import { 
  AlertTriangle, CalendarClock, FileText, MapPin, Save, Upload, Loader2 
} from "lucide-react";
import { toast } from '@/components/ui/sonner';
import { useAuth } from '@/context/AuthContext';
import MapSelector from './MapSelector';
import VoiceReporter from './VoiceReporter';
import { debounce } from 'lodash';
import { reportsService } from '@/services/reportsService';

// Form validation schema
const formSchema = z.object({
  title: z.string().min(5, "Title must be at least 5 characters"),
  incidentType: z.string().min(1, "Please select an incident type"),
  date: z.string().min(1, "Please select the incident date"),
  time: z.string().min(1, "Please select the incident time"),
  location: z.string().min(5, "Location must be at least 5 characters"),
  description: z.string().min(20, "Description must be at least 20 characters"),
  witnesses: z.string().optional(),
  evidence: z.string().optional(),
  coordinates: z.object({
    lat: z.number(),
    lng: z.number(),
    accuracy: z.number().optional(), // GPS accuracy in meters
  }).optional(),
});

type IncidentFormValues = z.infer<typeof formSchema>;

// List of incident types
const incidentTypes = [
  "Theft/Burglary", 
  "Vandalism", 
  "Assault", 
  "Suspicious Activity", 
  "Noise Complaint", 
  "Traffic Incident", 
  "Harassment", 
  "Fraud", 
  "Other"
];

const IncidentReportForm: React.FC = () => {
  const { user } = useAuth();
  const [showMap, setShowMap] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [isDetectingLocation, setIsDetectingLocation] = useState(false);
  const [detectedAddresses, setDetectedAddresses] = useState<string[]>([]);
  const [showAddressOptions, setShowAddressOptions] = useState(false);
  const [showManualCoordinates, setShowManualCoordinates] = useState(false);
  
  const form = useForm<IncidentFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      title: "",
      incidentType: "",
      date: new Date().toISOString().substr(0, 10),
      time: new Date().toTimeString().substr(0, 5),
      location: "",
      description: "",
      witnesses: "",
      evidence: "",
      coordinates: undefined,
    },
  });

  // Auto-detect location on component mount if no location is set
  useEffect(() => {
    const currentLocation = form.getValues("location");
    if (!currentLocation && navigator.geolocation) {
      detectCurrentLocation();
    }
  }, []);

  const detectCurrentLocation = useCallback(() => {
    console.log('🔍 [DEBUG] Detect location button clicked');
    
    if (!navigator.geolocation) {
      console.error('❌ Geolocation not supported');
      toast.error("Geolocation is not supported by your browser");
      return;
    }

    console.log('✅ Geolocation API available');
    setIsDetectingLocation(true);
    
    // Aggressive GPS-only options for maximum accuracy
    const options: PositionOptions = {
      enableHighAccuracy: true,  // Force GPS usage
      timeout: 45000,           // Extended timeout for GPS satellite lock
      maximumAge: 0             // No cache - always get fresh GPS reading
    };

    // Use watchPosition for better accuracy - it can improve location over time
    let watchId: number | null = null;
    let bestPosition: GeolocationPosition | null = null;
    let locationTimeout: NodeJS.Timeout;

    const processLocation = async (position: GeolocationPosition) => {
      const accuracy = position.coords.accuracy;
      
      console.log('Location detected:', { 
        lat: position.coords.latitude, 
        lng: position.coords.longitude, 
        accuracy,
        timestamp: new Date(position.timestamp).toLocaleTimeString(),
        source: accuracy > 1000 ? 'Network/WiFi' : accuracy > 100 ? 'Cell Tower' : 'GPS Satellite'
      });
      
      // REJECT locations with poor accuracy (> 1000m = network/WiFi location)
      if (accuracy > 1000) {
        console.warn(`Rejecting low accuracy location: ${accuracy}m - likely network-based`);
        toast.warning(`Low accuracy location detected (±${accuracy.toFixed(0)}m)`, {
          description: "Waiting for GPS satellite lock... Please ensure GPS is enabled and you're outdoors."
        });
        return; // Don't process this location
      }
      
      // Only accept if this is significantly better accuracy OR if we haven't found anything good yet
      const isSignificantlyBetter = !bestPosition || (accuracy < bestPosition.coords.accuracy * 0.5);
      const isFirstGoodReading = !bestPosition && accuracy <= 1000;
      
      if (isSignificantlyBetter || isFirstGoodReading) {
        bestPosition = position;
        
        const { latitude: lat, longitude: lng } = position.coords;
        
        // If we get excellent accuracy (< 20m), process immediately
        // Otherwise, wait a bit more to see if we can get better accuracy
        if (accuracy <= 20 || !watchId) {
          await geocodeAndSetLocation(position);
          
          if (watchId) {
            navigator.geolocation.clearWatch(watchId);
            watchId = null;
          }
          clearTimeout(locationTimeout);
          setIsDetectingLocation(false);
        } else {
          // Show intermediate update
          toast.loading(`Improving GPS accuracy... Currently ±${accuracy.toFixed(0)}m`, {
            description: "Getting better satellite lock..."
          });
        }
      }
    };

    const geocodeAndSetLocation = async (position: GeolocationPosition) => {
      const { latitude: lat, longitude: lng } = position.coords;
      
      try {
        console.log('Reverse geocoding coordinates:', { lat, lng, accuracy: position.coords.accuracy });
        
        // Multiple geocoding strategies for better accuracy
        const geocodingRequests = [
          // Strategy 1: Most specific addresses first
          {
            url: `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=street_address|premise|subpremise&key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY}`,
            priority: 1
          },
          // Strategy 2: Include neighborhood and sublocality
          {
            url: `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&result_type=street_address|premise|neighborhood|sublocality&key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY}`,
            priority: 2
          },
          // Strategy 3: Broader search with region bias for India
          {
            url: `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&region=in&key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY}`,
            priority: 3
          },
          // Strategy 4: Nearby places search for more context
          {
            url: `https://maps.googleapis.com/maps/api/place/nearbysearch/json?location=${lat},${lng}&radius=50&key=${import.meta.env.VITE_GOOGLE_MAPS_API_KEY}`,
            priority: 4,
            type: 'places'
          }
        ];
        
        let allAddresses: string[] = [];
        let bestResult: any = null;
        
        // Try each geocoding strategy
        for (const request of geocodingRequests) {
          try {
            const response = await fetch(request.url);
            const data = await response.json();
            
            console.log(`Geocoding strategy ${request.priority} response:`, data);
            
            if (data.status === 'OK' && data.results && data.results.length > 0) {
              if (request.type === 'places') {
                // Handle Places API response
                const placeAddresses = data.results
                  .filter((place: any) => place.vicinity || place.name)
                  .map((place: any) => place.vicinity || `${place.name}, ${place.vicinity || 'Bhopal'}`)
                  .slice(0, 2);
                allAddresses.push(...placeAddresses);
              } else {
                // Handle Geocoding API response
                const addresses = data.results
                  .slice(0, 3)
                  .map((result: any) => result.formatted_address);
                allAddresses.push(...addresses);
                
                if (!bestResult && request.priority <= 2) {
                  bestResult = data.results[0];
                }
              }
            }
          } catch (err) {
            console.warn(`Geocoding strategy ${request.priority} failed:`, err);
          }
        }
        
        // Remove duplicates and filter addresses
        const uniqueAddresses = allAddresses
          .filter((address, index, array) => array.indexOf(address) === index)
          .filter(address => address.includes('Bhopal')) // Filter for Bhopal area
          .slice(0, 4); // Limit to 4 options
        
        console.log('All unique address options:', uniqueAddresses);
        
        let finalAddress = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        if (uniqueAddresses.length > 0) {
          finalAddress = uniqueAddresses[0];
        }
        
        console.log('Final resolved address:', finalAddress);
        
        // Store all address options if we have multiple
        if (uniqueAddresses.length > 1) {
          setDetectedAddresses(uniqueAddresses);
          setShowAddressOptions(true);
        }
        
        // Set form values
        form.setValue("location", finalAddress);
        form.setValue("coordinates", { lat, lng, accuracy: position.coords.accuracy });
        
        // Show success message with accuracy info
        const accuracyText = position.coords.accuracy < 10 
          ? `📍 High precision (±${position.coords.accuracy.toFixed(0)}m)`
          : `📍 Good accuracy (±${position.coords.accuracy.toFixed(0)}m)`;
        
        if (uniqueAddresses.length > 1) {
          toast.success(`${uniqueAddresses.length} locations found! ${accuracyText}`, {
            description: `Selected: ${finalAddress.substring(0, 50)}${finalAddress.length > 50 ? '...' : ''}`
          });
        } else {
          toast.success(`Location detected! ${accuracyText}`, {
            description: finalAddress.substring(0, 60) + (finalAddress.length > 60 ? '...' : '')
          });
        }
        
      } catch (error) {
        console.error("Error getting address:", error);
        // Fallback to coordinates
        const fallback = `${lat.toFixed(6)}, ${lng.toFixed(6)}`;
        form.setValue("location", fallback);
        form.setValue("coordinates", { lat, lng, accuracy: position.coords.accuracy });
        toast.success("Location coordinates detected!", {
          description: `Accuracy: ±${position.coords.accuracy.toFixed(0)}m`
        });
      }
    };

    // Start location detection with watchPosition for better accuracy
    try {
      watchId = navigator.geolocation.watchPosition(
        processLocation,
        (error) => {
          console.error("Error getting location:", error);
          setIsDetectingLocation(false);
          
          let errorMessage = "Unable to retrieve your location";
          let description = "Please enter your location manually or try again.";
          
          switch (error.code) {
            case error.PERMISSION_DENIED:
              errorMessage = "Location Access Denied";
              description = "Please enable location permissions in your browser settings and try again.";
              break;
            case error.POSITION_UNAVAILABLE:
              errorMessage = "Location Unavailable";
              description = "Location information is unavailable. Please check your GPS settings.";
              break;
            case error.TIMEOUT:
              errorMessage = "Location Request Timeout";
              description = "Location request took too long. Please try again or enter manually.";
              break;
          }
          
          toast.error(errorMessage, { description });
          
          if (watchId) {
            navigator.geolocation.clearWatch(watchId);
          }
          clearTimeout(locationTimeout);
        },
        options
      );

      // Set a timeout to stop watching after reasonable time
      locationTimeout = setTimeout(() => {
        if (watchId) {
          navigator.geolocation.clearWatch(watchId);
          watchId = null;
        }
        
        if (bestPosition) {
          if (bestPosition.coords.accuracy > 1000) {
            toast.error("Only network-based location available", {
              description: "Please enable GPS and go outdoors for precise location. Using fallback coordinates."
            });
          }
          geocodeAndSetLocation(bestPosition);
        } else {
          toast.error("No location detected", {
            description: "Please ensure GPS is enabled and location permissions are granted."
          });
        }
        
        setIsDetectingLocation(false);
      }, 30000); // Extended to 30 seconds for GPS lock

    } catch (error) {
      console.error("Geolocation watch failed:", error);
      setIsDetectingLocation(false);
      toast.error("Location detection failed", {
        description: "Please enter your location manually."
      });
    }
  }, [form]);

  const requestLocationPermission = useCallback(() => {
    console.log('🔒 Manually requesting location permission...');
    
    if (!navigator.geolocation) {
      toast.error("Geolocation is not supported by your browser");
      return;
    }
    
    navigator.geolocation.getCurrentPosition(
      (position) => {
        console.log('✅ Permission granted, location:', position);
        toast.success('Permission granted! Now try "Detect My Location"');
      },
      (error) => {
        console.error('❌ Permission denied:', error);
        let errorMessage = "Permission denied";
        let description = "Please check browser settings and enable location access.";
        
        switch (error.code) {
          case error.PERMISSION_DENIED:
            errorMessage = "Location Access Denied";
            description = "Please enable location permissions in your browser settings and refresh the page.";
            break;
          case error.POSITION_UNAVAILABLE:
            errorMessage = "Location Unavailable";
            description = "Location information is unavailable. Please check your device GPS settings.";
            break;
          case error.TIMEOUT:
            errorMessage = "Location Request Timeout";
            description = "Location request took too long. Please try again.";
            break;
        }
        
        toast.error(errorMessage, { description });
      },
      { 
        enableHighAccuracy: false, 
        timeout: 5000,
        maximumAge: 0
      }
    );
  }, []);

  const selectAddress = (address: string) => {
    form.setValue("location", address);
    setShowAddressOptions(false);
    toast.success("Address selected successfully!");
  };

  const handleLocationSelect = (address: string, coordinates: { lat: number; lng: number }) => {
    console.log('Location selected:', address, coordinates);
    form.setValue("location", address);
    form.setValue("coordinates", coordinates);
  };

  const handleVoiceTranscript = (transcript: string) => {
    if (transcript) {
      console.log('Voice transcript received:', transcript);
      form.setValue("description", transcript);
    }
  };

  const handleShowMap = useCallback(
    debounce(() => {
      console.log('Show Map button tapped, showMap:', !showMap);
      setShowMap(prev => !prev);
    }, 300),
    [showMap]
  );

  async function onSubmit(values: IncidentFormValues) {
    console.log("Form submitted:", values);
    setFormError(null);
    try {
      // Prepare payload for reports endpoint
      // Prepare location data
      const locationData: any = {
        address: values.location || 'No address provided',
      };

      // Add coordinates if available
      if (values.coordinates) {
        locationData.lat = values.coordinates.lat;
        locationData.lng = values.coordinates.lng;
        locationData.latitude = values.coordinates.lat;
        locationData.longitude = values.coordinates.lng;
      }

      const reportData = {
        title: values.title,
        description: values.description,
        incidentType: values.incidentType,
        date: values.date,
        time: values.time,
        location: locationData,
        witnesses: values.witnesses || '',
        evidence: values.evidence || '',
        status: 'PENDING', // Default status for new reports
        priority: 'MEDIUM', // Default priority
        createdBy: user?.id || undefined,
        // Include locationString as a fallback for older API versions
        locationString: values.location || 'No address provided',
      };
      
      await reportsService.create(reportData);
      toast.success("Report submitted successfully", {
        description: "Your report has been received and will be reviewed shortly.",
      });
      form.reset();
      setShowMap(false);
    } catch (error: any) {
      console.error("Error submitting report:", error);
      setFormError(
        error?.response?.data?.message ||
        error?.message ||
        "Failed to submit report. Please try again."
      );
      toast.error("Failed to submit report", {
        description: error?.response?.data?.message || error?.message || "Unknown error occurred."
      });
    }
  }

  return (
    <div className="container mx-auto p-4">
      {formError && <p className="text-red-600 mb-4">{formError}</p>}
      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="title"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Incident Title</FormLabel>
                  <FormControl>
                    <Input placeholder="Brief title describing the incident" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="incidentType"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Incident Type</FormLabel>
                  <Select onValueChange={field.onChange} defaultValue={field.value}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select incident type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent className="w-56 bg-background/80 backdrop-blur-md border border-border shadow-xl">
                      {incidentTypes.map((type) => (
                        <SelectItem key={type} value={type}>{type}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          
          <div className="grid gap-4 md:grid-cols-2">
            <FormField
              control={form.control}
              name="date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date of Incident</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <CalendarClock className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input type="date" className="pl-10" {...field} />
                    </div>
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            
            <FormField
              control={form.control}
              name="time"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Time of Incident</FormLabel>
                  <FormControl>
                    <Input type="time" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          
          <FormField
            control={form.control}
            name="location"
            render={({ field }) => (
                              <FormItem>
                <FormLabel>Location</FormLabel>
                <div className="space-y-3">
                  <FormControl>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                      <Input 
                        placeholder="Street address or location description" 
                        className="pl-10" 
                        {...field} 
                      />
                      {isDetectingLocation && (
                        <div className="absolute right-3 top-2.5">
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        </div>
                      )}
                    </div>
                  </FormControl>
                  
                  <div className="flex gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={detectCurrentLocation}
                      disabled={isDetectingLocation}
                      className="flex items-center gap-2"
                    >
                      {isDetectingLocation ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <MapPin className="h-4 w-4" />
                      )}
                      {isDetectingLocation ? "Detecting..." : "Detect My Location"}
                    </Button>
                    
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={requestLocationPermission}
                      className="flex items-center gap-2 bg-green-50 hover:bg-green-100 border-green-200 text-green-700"
                    >
                      🔒 Request Permission
                    </Button>
                    
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        console.log('🧪 Testing geolocation API...');
                        console.log('Navigator available:', !!navigator);
                        console.log('Geolocation available:', !!navigator.geolocation);
                        console.log('HTTPS?', window.location.protocol === 'https:');
                        console.log('URL:', window.location.href);
                        
                        toast.info('Check console logs for geolocation API status');
                      }}
                      className="flex items-center gap-2 bg-blue-50 hover:bg-blue-100 border-blue-200 text-blue-700"
                    >
                      🧪 Debug API
                    </Button>
                    
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleShowMap}
                      onTouchStart={() => console.log('Show Map button touched in IncidentReportForm')}
                    >
                      {showMap ? "Hide Map" : "Show Map & Select"}
                    </Button>
                    
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setShowManualCoordinates(!showManualCoordinates)}
                      className="text-xs"
                    >
                      Manual GPS
                    </Button>
                  </div>
                  
                  {/* Address Selection Options */}
                  {showAddressOptions && detectedAddresses.length > 0 && (
                    <div className="mt-3 p-3 bg-muted/50 rounded-lg border">
                      <p className="text-sm font-medium mb-2 text-muted-foreground">
                        Multiple addresses found. Select the most accurate one:
                      </p>
                      <div className="space-y-2">
                        {detectedAddresses.map((address, index) => (
                          <button
                            key={index}
                            type="button"
                            onClick={() => selectAddress(address)}
                            className={`w-full text-left p-2 rounded border transition-colors hover:bg-accent hover:text-accent-foreground ${
                              form.getValues('location') === address 
                                ? 'bg-primary/10 border-primary text-primary' 
                                : 'bg-background border-border'
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <MapPin className="h-4 w-4 mt-0.5 flex-shrink-0" />
                              <span className="text-sm">{address}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setShowAddressOptions(false)}
                        className="mt-2 text-xs text-muted-foreground hover:text-foreground"
                      >
                        Hide options
                      </button>
                    </div>
                  )}
                  
                  {/* Manual Coordinates Input */}
                  {showManualCoordinates && (
                    <div className="mt-3 p-3 bg-muted/50 rounded-lg border">
                      <p className="text-sm font-medium mb-2 text-muted-foreground">
                        Enter precise GPS coordinates manually:
                      </p>
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="text-xs text-muted-foreground">Latitude</label>
                          <Input
                            type="number"
                            step="any"
                            placeholder="23.2505"
                            className="text-xs h-8"
                            value={form.getValues("coordinates")?.lat || ''}
                            onChange={(e) => {
                              const lat = parseFloat(e.target.value);
                              const currentCoords = form.getValues("coordinates") || {};
                              if (!isNaN(lat)) {
                                form.setValue("coordinates", { ...currentCoords, lat });
                              }
                            }}
                          />
                        </div>
                        <div>
                          <label className="text-xs text-muted-foreground">Longitude</label>
                          <Input
                            type="number"
                            step="any"
                            placeholder="77.4065"
                            className="text-xs h-8"
                            value={form.getValues("coordinates")?.lng || ''}
                            onChange={(e) => {
                              const lng = parseFloat(e.target.value);
                              const currentCoords = form.getValues("coordinates") || {};
                              if (!isNaN(lng)) {
                                form.setValue("coordinates", { ...currentCoords, lng });
                              }
                            }}
                          />
                        </div>
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="mt-2 h-7 text-xs"
                        onClick={() => {
                          const coords = form.getValues("coordinates");
                          if (coords?.lat && coords?.lng) {
                            form.setValue("location", `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`);
                            toast.success("Manual coordinates set!");
                          }
                        }}
                      >
                        Use These Coordinates
                      </Button>
                    </div>
                  )}
                  
                  {/* Display detected coordinates with accuracy indicator */}
                  {form.getValues("coordinates") && (
                    <div className="text-xs bg-muted/30 p-2 rounded border">
                      <div className="flex items-center gap-2">
                        <span>📍 GPS:</span>
                        <span className="font-mono">{form.getValues("coordinates")?.lat?.toFixed(6)}, {form.getValues("coordinates")?.lng?.toFixed(6)}</span>
                        {form.getValues("coordinates")?.accuracy && (
                          <span className={`px-2 py-1 rounded text-xs font-medium ${
                            form.getValues("coordinates")!.accuracy! <= 20 
                              ? 'bg-green-100 text-green-800' // Excellent GPS accuracy
                              : form.getValues("coordinates")!.accuracy! <= 100
                              ? 'bg-yellow-100 text-yellow-800' // Good accuracy
                              : form.getValues("coordinates")!.accuracy! <= 1000
                              ? 'bg-orange-100 text-orange-800' // Poor accuracy
                              : 'bg-blue-100 text-blue-800' // Network-based (changed from red to blue for Linux)
                          }`}>
                            {form.getValues("coordinates")!.accuracy! <= 20 
                              ? `🛰️ Excellent ±${form.getValues("coordinates")!.accuracy!.toFixed(0)}m`
                              : form.getValues("coordinates")!.accuracy! <= 100
                              ? `📡 Good ±${form.getValues("coordinates")!.accuracy!.toFixed(0)}m`
                              : form.getValues("coordinates")!.accuracy! <= 1000
                              ? `📶 Fair ±${form.getValues("coordinates")!.accuracy!.toFixed(0)}m`
                              : `� Network ±${(form.getValues("coordinates")!.accuracy! / 1000).toFixed(1)}km`
                            }
                          </span>
                        )}
                      </div>
                      {form.getValues("coordinates")?.accuracy && form.getValues("coordinates")!.accuracy! > 1000 && (
                        <div className="flex items-center gap-2 mt-1">
                          <p className="text-blue-600 text-xs">
                            🐧 Network-based location (normal for Linux/desktop)
                          </p>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              form.setValue("coordinates", undefined);
                              form.setValue("location", "");
                              detectCurrentLocation();
                            }}
                            className="h-6 text-xs px-2"
                          >
                            � Retry
                          </Button>
                        </div>
                      )}
                    </div>
                  )}
                  
                  {isDetectingLocation && (
                    <div className="text-sm text-blue-600 bg-blue-50 p-3 rounded-md border border-blue-200">
                      <div className="flex items-center gap-2">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>🛰️ Acquiring GPS satellite lock...</span>
                      </div>
                      <p className="text-xs mt-1 text-blue-700">
                        For best results: Go outdoors • Enable high-accuracy GPS • Wait for satellite lock
                      </p>
                    </div>
                  )}
                  
                  {!isDetectingLocation && !form.getValues("location") && (
                    <div className="text-sm text-gray-600 bg-gray-50 p-3 rounded-md border border-gray-200">
                      <div className="flex items-start gap-2">
                        <span>�️</span>
                        <div>
                          <strong>Location Detection:</strong>
                          <div className="mt-1 text-xs space-y-2">
                            <div>
                              <strong>📱 Mobile devices:</strong>
                              <ul className="ml-2 space-y-1">
                                <li>• Go outdoors for GPS satellite lock (±5-20m accuracy)</li>
                                <li>• Enable high-accuracy mode in device settings</li>
                                <li>• Wait 30-60 seconds for precise location</li>
                              </ul>
                            </div>
                            <div>
                              <strong>🐧 Linux/Desktop:</strong>
                              <ul className="ml-2 space-y-1">
                                <li>• Uses network location (±2-15km accuracy)</li>
                                <li>• Use "🧪 Test Location" button for development</li>
                                <li>• Or enter coordinates manually with "Manual GPS"</li>
                              </ul>
                            </div>
                          </div>
                          <p className="mt-2 text-xs text-amber-700">
                            💡 For production use, test on mobile devices with GPS
                          </p>
                        </div>
                      </div>
                    </div>
                  )}
                  
                  {showMap && (
                    <MapSelector 
                      onLocationSelect={handleLocationSelect}
                      initialCoordinates={form.getValues("coordinates") as { lat: number; lng: number } | undefined}
                      provider="google"
                    />
                  )}
                  
                  <FormMessage />
                </div>
              </FormItem>
            )}
          />
          
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Description</FormLabel>
                <FormControl>
                  <div className="relative">
                    <FileText className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                    <Textarea 
                      placeholder="Detailed description of what happened"
                      className="min-h-[120px] pl-10"
                      {...field} 
                    />
                  </div>
                </FormControl>
                <FormDescription>
                  Please provide as much detail as possible about the incident
                </FormDescription>
                <FormMessage />
                
                <div className="mt-3 border-t pt-3">
                  <p className="text-sm font-medium mb-2">Voice Reporting</p>
                  <VoiceReporter onTranscriptChange={handleVoiceTranscript} />
                </div>
              </FormItem>
            )}
          />
          
          <FormField
            control={form.control}
            name="witnesses"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Witnesses</FormLabel>
                <FormControl>
                  <Textarea 
                    placeholder="Names and contact information of any witnesses (optional)"
                    className="min-h-[80px]"
                    {...field} 
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          
          <FormField
            control={form.control}
            name="evidence"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Evidence</FormLabel>
                <div className="flex items-center gap-4">
                  <Button type="button" variant="outline" className="w-full">
                    <Upload className="mr-2 h-4 w-4" /> Upload Files
                  </Button>
                </div>
                <FormDescription>
                  Upload photos, videos, or documents related to the incident (coming soon)
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />

          <div className="bg-amber-50 border border-amber-200 p-4 rounded-md flex gap-3">
            <AlertTriangle className="h-5 w-5 text-amber-500 shrink-0 mt-0.5" />
            <p className="text-sm text-amber-800">
              Filing a false report is a serious offense. Please ensure all information provided is accurate to the best of your knowledge.
            </p>
          </div>
          
          <Button type="submit" className="w-full" disabled={form.formState.isSubmitting}>
            <Save className="mr-2 h-4 w-4" /> Submit Report
          </Button>
        </form>
      </Form>
    </div>
  );
};

export default IncidentReportForm;