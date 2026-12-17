export type PlatformType = 'makeshop' | 'shopify';

export type IroItemType =
  | 'hanhaba'
  | 'kyobukuro'
  | 'kimono'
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
