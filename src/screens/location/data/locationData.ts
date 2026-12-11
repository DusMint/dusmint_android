export interface SavedAddressItem {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  name: string;
  houseNo: string;
  streetArea: string;
  landmark?: string;
  pincode: string;
  distanceKm: string;
  latitude: number;
  longitude: number;
  isSelected: boolean;
  isDefault: boolean;
}

export interface PlaceSuggestion {
  id: string;
  mainText: string;
  secondaryText: string;
  latitude: number;
  longitude: number;
}

export const INITIAL_SAVED_ADDRESSES: SavedAddressItem[] = [];

export const MOCK_PLACES_DATABASE: PlaceSuggestion[] = [
  {
    id: 'plc-1',
    mainText: 'Vijay Nagar',
    secondaryText: 'Indore, Madhya Pradesh 452010',
    latitude: 22.7533,
    longitude: 75.8937,
  },
  {
    id: 'plc-2',
    mainText: 'Mominpura',
    secondaryText: 'Indore, Madhya Pradesh 452002',
    latitude: 22.7215,
    longitude: 75.8648,
  },
  {
    id: 'plc-3',
    mainText: 'Palasia (Old & New)',
    secondaryText: 'Indore, Madhya Pradesh 452001',
    latitude: 22.7244,
    longitude: 75.8839,
  },
  {
    id: 'plc-4',
    mainText: 'Bhawarkua Square',
    secondaryText: 'Indore, Madhya Pradesh 452001',
    latitude: 22.6926,
    longitude: 75.8676,
  },
  {
    id: 'plc-5',
    mainText: 'Mahalaxmi Nagar',
    secondaryText: 'Indore, Madhya Pradesh 452010',
    latitude: 22.7631,
    longitude: 75.9022,
  },
  {
    id: 'plc-6',
    mainText: 'Rajwada Palace Area',
    secondaryText: 'MG Road, Indore, Madhya Pradesh 452002',
    latitude: 22.7186,
    longitude: 75.8553,
  },
  {
    id: 'plc-7',
    mainText: 'Annapurna Mandir Road',
    secondaryText: 'Indore, Madhya Pradesh 452009',
    latitude: 22.6987,
    longitude: 75.8398,
  },
];

