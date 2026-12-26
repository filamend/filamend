import json from './stock.json'

export interface StockPreset {
  printers: string[]
  variants: string[]
  values: Record<string, string | string[]>
}

/** A maker's ranges in °C, with the source as the filament table records it. */
export interface Maker {
  material: string
  nozzle: [number, number]
  bed: [number, number]
  /** What the preset of this repository prints with after the first layer. */
  temperature: string
  /** Bed temperatures the preset of this repository sets on purpose, by setting. */
  plates: Record<string, number>
  /** Nozzle size -> the stock preset it is based on. */
  parents: Record<string, string>
  source: string
  url: string | null
  /** The day it was read; null where nobody wrote it down. */
  read: string | null
}

export interface Stock {
  source: { app: string; version: string; url: string }
  printers: string[]
  /** Printer -> its retraction length, which a filament preset with "nil" uses. */
  retraction: Record<string, string>
  unsupportedPlates: string[]
  plateKeys: Record<string, string>
  process: Record<string, StockPreset>
  filament: Record<string, StockPreset>
  makers: Record<string, Maker>
}

/** Bambu's stock values and the makers' ranges, written by src/page_data.py. */
export const stock = json as unknown as Stock

/** The stock value for a hotend variant. */
export function stockValue(preset: StockPreset | undefined, key: string, variant = ''): string | undefined {
  const value = preset?.values[key]
  return Array.isArray(value) ? (value[preset!.variants.indexOf(variant)] ?? value[0]) : value
}
