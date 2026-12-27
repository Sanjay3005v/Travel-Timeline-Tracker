/**
 * Realistic sample Google Timeline.json (semanticSegments format)
 * representing a 12-day South India Grand Tour across Karnataka, Kerala,
 * Tamil Nadu, Puducherry, Andhra Pradesh, Telangana, and Goa.
 */
export const SAMPLE_TIMELINE_JSON = {
  semanticSegments: [
    {
      startTime: '2025-11-01T07:00:00.000+05:30',
      endTime: '2025-11-01T08:30:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Indiranagar, Bengaluru',
          placeAddress: 'Bengaluru, Karnataka, India',
          semanticType: 'HOME',
          placeLocation: { latLng: '12.9716° N, 77.6412° E' },
        },
      },
    },
    {
      startTime: '2025-11-01T08:30:00.000+05:30',
      endTime: '2025-11-01T11:30:00.000+05:30',
      activity: {
        start: { latLng: '12.9716° N, 77.6412° E' },
        end: { latLng: '12.3052° N, 76.6552° E' },
        distanceMeters: 145000,
        topCandidate: { type: 'IN_PASSENGER_VEHICLE' },
      },
    },
    {
      startTime: '2025-11-01T11:30:00.000+05:30',
      endTime: '2025-11-02T09:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Mysore Palace, Mysuru',
          placeAddress: 'Mysuru, Karnataka, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '12.3052° N, 76.6552° E' },
        },
      },
    },
    {
      startTime: '2025-11-02T09:00:00.000+05:30',
      endTime: '2025-11-02T16:30:00.000+05:30',
      timelinePath: [
        { point: '12.3052° N, 76.6552° E', time: '2025-11-02T09:00:00.000+05:30' },
        { point: '11.6854° N, 76.1320° E', time: '2025-11-02T11:30:00.000+05:30' },
        { point: '11.2588° N, 75.7804° E', time: '2025-11-02T13:30:00.000+05:30' },
        { point: '9.9658° N, 76.2421° E', time: '2025-11-02T16:30:00.000+05:30' },
      ],
    },
    {
      startTime: '2025-11-02T16:30:00.000+05:30',
      endTime: '2025-11-04T10:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Fort Kochi, Ernakulam',
          placeAddress: 'Kochi, Kerala, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '9.9658° N, 76.2421° E' },
        },
      },
    },
    {
      startTime: '2025-11-04T10:00:00.000+05:30',
      endTime: '2025-11-04T13:45:00.000+05:30',
      activity: {
        start: { latLng: '9.9658° N, 76.2421° E' },
        end: { latLng: '10.0889° N, 77.0595° E' },
        distanceMeters: 128000,
        topCandidate: { type: 'IN_PASSENGER_VEHICLE' },
      },
    },
    {
      startTime: '2025-11-04T13:45:00.000+05:30',
      endTime: '2025-11-05T14:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Munnar Tea Gardens',
          placeAddress: 'Munnar, Kerala, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '10.0889° N, 77.0595° E' },
        },
      },
    },
    {
      startTime: '2025-11-05T14:00:00.000+05:30',
      endTime: '2025-11-05T18:00:00.000+05:30',
      activity: {
        start: { latLng: '10.0889° N, 77.0595° E' },
        end: { latLng: '9.9195° N, 78.1193° E' },
        distanceMeters: 152000,
        topCandidate: { type: 'IN_PASSENGER_VEHICLE' },
      },
    },
    {
      startTime: '2025-11-05T18:00:00.000+05:30',
      endTime: '2025-11-06T16:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Meenakshi Amman Temple, Madurai',
          placeAddress: 'Madurai, Tamil Nadu, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '9.9195° N, 78.1193° E' },
        },
      },
    },
    {
      startTime: '2025-11-06T16:00:00.000+05:30',
      endTime: '2025-11-06T22:15:00.000+05:30',
      activity: {
        start: { latLng: '9.9195° N, 78.1193° E' },
        end: { latLng: '11.9341° N, 79.8306° E' },
        distanceMeters: 342000,
        topCandidate: { type: 'IN_TRAIN' },
      },
    },
    {
      startTime: '2025-11-06T22:15:00.000+05:30',
      endTime: '2025-11-08T09:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'White Town & Promenade, Puducherry',
          placeAddress: 'Puducherry, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '11.9341° N, 79.8306° E' },
        },
      },
    },
    {
      startTime: '2025-11-08T09:00:00.000+05:30',
      endTime: '2025-11-08T12:00:00.000+05:30',
      activity: {
        start: { latLng: '11.9341° N, 79.8306° E' },
        end: { latLng: '13.0500° N, 80.2824° E' },
        distanceMeters: 155000,
        topCandidate: { type: 'IN_PASSENGER_VEHICLE' },
      },
    },
    {
      startTime: '2025-11-08T12:00:00.000+05:30',
      endTime: '2025-11-09T11:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Marina Beach & Mylapore, Chennai',
          placeAddress: 'Chennai, Tamil Nadu, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '13.0500° N, 80.2824° E' },
        },
      },
    },
    {
      startTime: '2025-11-09T11:00:00.000+05:30',
      endTime: '2025-11-09T11:30:00.000+05:30',
      activity: {
        start: { latLng: '13.0500° N, 80.2824° E' },
        end: { latLng: '13.0827° N, 80.2707° E' },
        distanceMeters: 4200,
        topCandidate: { type: 'WALKING' },
      },
    },
    {
      startTime: '2025-11-09T13:00:00.000+05:30',
      endTime: '2025-11-09T14:25:00.000+05:30',
      activity: {
        start: { latLng: '12.9941° N, 80.1709° E' },
        end: { latLng: '17.2403° N, 78.4294° E' },
        distanceMeters: 520000,
        topCandidate: { type: 'FLYING' },
      },
    },
    {
      startTime: '2025-11-09T15:15:00.000+05:30',
      endTime: '2025-11-11T10:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Charminar & Hussain Sagar, Hyderabad',
          placeAddress: 'Hyderabad, Telangana, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '17.3616° N, 78.4747° E' },
        },
      },
    },
    {
      startTime: '2025-11-11T11:00:00.000+05:30',
      endTime: '2025-11-11T12:20:00.000+05:30',
      activity: {
        start: { latLng: '17.2403° N, 78.4294° E' },
        end: { latLng: '15.3800° N, 73.8314° E' },
        distanceMeters: 535000,
        topCandidate: { type: 'FLYING' },
      },
    },
    {
      startTime: '2025-11-11T13:00:00.000+05:30',
      endTime: '2025-11-12T15:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Baga & Fontainhas, Goa',
          placeAddress: 'Panaji, Goa, India',
          semanticType: 'PLACE',
          placeLocation: { latLng: '15.4909° N, 73.8278° E' },
        },
      },
    },
    {
      startTime: '2025-11-12T16:30:00.000+05:30',
      endTime: '2025-11-12T17:45:00.000+05:30',
      activity: {
        start: { latLng: '15.3800° N, 73.8314° E' },
        end: { latLng: '13.1986° N, 77.7066° E' },
        distanceMeters: 485000,
        topCandidate: { type: 'FLYING' },
      },
    },
    {
      startTime: '2025-11-12T18:15:00.000+05:30',
      endTime: '2025-11-12T19:30:00.000+05:30',
      activity: {
        start: { latLng: '13.1986° N, 77.7066° E' },
        end: { latLng: '12.9716° N, 77.6412° E' },
        distanceMeters: 36400,
        topCandidate: { type: 'IN_PASSENGER_VEHICLE' },
      },
    },
    {
      startTime: '2025-11-12T19:30:00.000+05:30',
      endTime: '2025-11-12T22:00:00.000+05:30',
      visit: {
        topCandidate: {
          placeName: 'Indiranagar, Bengaluru',
          placeAddress: 'Bengaluru, Karnataka, India',
          semanticType: 'HOME',
          placeLocation: { latLng: '12.9716° N, 77.6412° E' },
        },
      },
    },
  ],
};
