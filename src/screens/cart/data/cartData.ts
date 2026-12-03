import { ProductItem } from '../../home/data/homeData';

export interface BillSummary {
  itemTotalPaise: number;
  itemMrpPaise: number;
  savingsPaise: number;
  handlingFeePaise: number;
  partnerFeePaise: number;
  smallCartFeePaise: number;
  deliveryFeePaise: number;
  tipPaise: number;
  couponDiscountPaise: number;
  grandTotalPaise: number;
  freeDeliveryThresholdPaise: number;
  amountNeededForFreeDeliveryPaise: number;
  isFreeDelivery: boolean;
}

export interface ReceiverDetails {
  name: string;
  phone: string;
  houseNo?: string;
  floorNo?: string;
  buildingStreet?: string;
  areaLocality?: string;
  latitude?: number;
  longitude?: number;
}

export const DID_YOU_FORGET_TABS = [
  'Did you forget?',
];

export const FORGET_PRODUCTS: Record<string, ProductItem[]> = {
  'Did you forget?': [
    {
      id: 'fg-1',
      name: 'Fresh Green Coriander (Dhaniya)',
      price: 10,
      mrp: 15,
      quantityLabel: '100 g',
      rating: 4.8,
      ratingCount: 520,
      deliveryMins: '10 MINS',
      imageUrl: 'https://images.unsplash.com/photo-1592924357228-91a4daadcfea?w=200',
      tag: 'BESTSELLER',
      category: 'fresh',
      inStock: true,
    },
    {
      id: 'fg-2',
      name: 'Fresh Green Chillies (Hari Mirch)',
      price: 12,
      mrp: 18,
      quantityLabel: '100 g',
      rating: 4.7,
      ratingCount: 410,
      deliveryMins: '10 MINS',
      imageUrl: 'https://images.unsplash.com/photo-1566385101042-1a0aa0c1268c?w=200',
      category: 'fresh',
      inStock: true,
    },
    {
      id: 'fg-3',
      name: 'Fresh Juicy Lemon (Nimbu)',
      price: 20,
      mrp: 28,
      quantityLabel: '4 pcs',
      rating: 4.9,
      ratingCount: 680,
      deliveryMins: '10 MINS',
      imageUrl: 'https://images.unsplash.com/photo-1533089860892-a7c6f0a88666?w=200',
      tag: 'BESTSELLER',
      category: 'fresh',
      inStock: true,
    },
    {
      id: 'fg-4',
      name: 'Fresh Curry Leaves (Kadi Patta)',
      price: 8,
      mrp: 12,
      quantityLabel: '50 g',
      rating: 4.6,
      ratingCount: 300,
      deliveryMins: '10 MINS',
      imageUrl: 'https://images.unsplash.com/photo-1618512496248-a07fe83aa8cb?w=200',
      category: 'fresh',
      inStock: true,
    },
    {
      id: 'fg-7',
      name: 'Fresh Malai Paneer',
      price: 90,
      mrp: 110,
      quantityLabel: '200 g',
      rating: 4.9,
      ratingCount: 840,
      deliveryMins: '10 MINS',
      imageUrl: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=200',
      tag: 'BESTSELLER',
      category: 'dairy',
      inStock: true,
    },
  ],
};

export function calculateBill(
  itemTotalPaise: number,
  tipPaise: number = 0,
  couponDiscountPaise: number = 0
): BillSummary {
  // Approximate MRP: 25% higher than itemTotal
  const itemMrpPaise = Math.round(itemTotalPaise * 1.25);
  const savingsPaise = Math.max(0, itemMrpPaise - itemTotalPaise + couponDiscountPaise);

  const freeDeliveryThresholdPaise = 20000; // ₹200
  const isFreeDelivery = itemTotalPaise >= freeDeliveryThresholdPaise;
  const deliveryFeePaise = isFreeDelivery ? 0 : 3500; // ₹35
  const amountNeededForFreeDeliveryPaise = Math.max(
    0,
    freeDeliveryThresholdPaise - itemTotalPaise
  );

  const handlingFeePaise = itemTotalPaise > 0 ? 1000 : 0; // ₹10
  const partnerFeePaise = itemTotalPaise > 0 ? 2000 : 0; // ₹20
  const smallCartFeePaise = itemTotalPaise > 0 && itemTotalPaise < 4900 ? 1500 : 0; // ₹15 if < ₹49

  const grandTotalPaise = Math.max(
    0,
    itemTotalPaise +
    handlingFeePaise +
    partnerFeePaise +
    smallCartFeePaise +
    deliveryFeePaise +
    tipPaise -
    couponDiscountPaise
  );

  return {
    itemTotalPaise,
    itemMrpPaise,
    savingsPaise,
    handlingFeePaise,
    partnerFeePaise,
    smallCartFeePaise,
    deliveryFeePaise,
    tipPaise,
    couponDiscountPaise,
    grandTotalPaise,
    freeDeliveryThresholdPaise,
    amountNeededForFreeDeliveryPaise,
    isFreeDelivery,
  };
}

