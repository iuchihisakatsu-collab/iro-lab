// app/lib/orders/types.ts
export type PlatformType = 'makeshop' | 'shopify';

export type IroItemType =
  | 'hanhaba'
  | 'kyobukuro'
  | 'kimono'
  | 'kimono_hitoe'
  | 'kimono_awase'
  | 'zori'
  | 'haneri'
  | 'obiage';

export interface OrderPayload {
  title: string;
  serialNumber: string;
  imageUrl: string;
  itemType?: IroItemType;
  creationMode?: 'geometric' | 'zori' | 'ai';
  specSummary?: string;
  vendor?: string;
  designFee?: number;
}

export interface OrderResult {
  success: boolean;
  redirectUrl?: string;
  productId?: string | number;
  message?: string;
}
