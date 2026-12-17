import { IroItemType, OrderPayload, OrderResult } from './types';

const MAKESHOP_ITEM_URLS: Record<IroItemType, string> = {
  hanhaba: 'https://store.gofukuyasan.com/view/item/000000007300',
  kyobukuro: 'https://store.gofukuyasan.com/view/item/000000007300',
  kimono: 'https://store.gofukuyasan.com/view/item/000000007312',
  // TODO: 商品ページ登録後に実URLへ差し替え
  haneri: 'https://store.gofukuyasan.com/',
  obiage: 'https://store.gofukuyasan.com/',
  zori: 'https://store.gofukuyasan.com/',
};

export async function processMakeshopOrder(
  payload: OrderPayload
): Promise<OrderResult> {
  const {
    title,
    serialNumber,
    imageUrl,
    itemType = 'hanhaba',
    specSummary,
  } = payload;
  let finalImageUrl = imageUrl;

  if (finalImageUrl.startsWith('data:')) {
    const uploadRes = await fetch('/api/upload-blob', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        base64Data: finalImageUrl,
        filename: `${serialNumber}_${itemType}.png`,
      }),
    });
    const uploadData = await uploadRes.json();
    if (!uploadRes.ok || !uploadData.url) {
      throw new Error('画像ストレージへの保存に失敗しました');
    }
    finalImageUrl = uploadData.url;
  }

  const emailRes = await fetch('/api/send-email', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl: finalImageUrl,
      komonId: serialNumber,
      title: title || '（無題）',
      itemType,
      specSummary,
    }),
  });
  const emailData = await emailRes.json();
  if (!emailRes.ok || !emailData.success) {
    throw new Error('工房への送信メール作成に失敗しました');
  }

  const clipText = [
    `ID: ${serialNumber}`,
    `品名: ${title || '（無題）'}`,
    specSummary || '',
  ]
    .filter(Boolean)
    .join('\n');
  await navigator.clipboard.writeText(clipText).catch(() => {});

  const baseUrl = MAKESHOP_ITEM_URLS[itemType] || MAKESHOP_ITEM_URLS.hanhaba;
  const params = new URLSearchParams({
    komon_id: serialNumber,
    title: title || '（無題）',
    image_url: finalImageUrl,
    item_type: itemType,
  });

  return {
    success: true,
    redirectUrl: `${baseUrl}?${params.toString()}`,
    message: '[工房へのデータ送信完了]\n注文画面へ移動します。内容をご確認ください。',
  };
}
