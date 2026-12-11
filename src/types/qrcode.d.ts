/**
 * Minimal declaration for the `qrcode` package (no bundled types are
 * installed). Only the data-URL renderer the invite card imports is declared.
 */
declare module "qrcode" {
  type QRCodeRenderOptions = {
    width?: number
    margin?: number
    color?: { dark?: string; light?: string }
  }

  const QRCode: {
    toDataURL(text: string, options?: QRCodeRenderOptions): Promise<string>
  }

  export default QRCode
}
