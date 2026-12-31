// Names and places of the settings in Bambu Studio 2.9.2, from its source: PrintConfig.cpp (labels) and Tab.cpp (tabs).

export interface Setting {
  name: string
  menu: string
  unit?: string
  /** What Bambu Studio shows for a stored value. */
  options?: Record<string, string>
}

const onOff = { '0': 'off', '1': 'on' }
const speed = 'Process > Speed > Other layers speed'
const cooling = 'Filament > Cooling > Part cooling fan'
const plate = (name: string): Record<string, Setting> =>
  Object.fromEntries(
    Object.entries({
      supertack_plate_temp: 'Bambu Cool Plate SuperTack',
      cool_plate_temp: 'Cool Plate',
      eng_plate_temp: 'Engineering Plate',
      hot_plate_temp: 'Smooth PEI Plate / High Temp Plate',
      textured_plate_temp: 'Textured PEI Plate',
      effect_plate_temp: '3D Effect Plate',
    }).map(([key, label]) => [
      `${key}${name === 'Initial layer' ? '_initial_layer' : ''}`,
      { name: `${label}, ${name.toLowerCase()}`, menu: 'Filament > Filament > Print temperature', unit: '°C' },
    ]),
  )

export const settings: Record<string, Setting> = {
  curr_bed_type: { name: 'Bed type', menu: 'Prepare, below the printer' },
  layer_height: { name: 'Layer height', menu: 'Process > Quality > Layer height', unit: 'mm' },
  outer_wall_line_width: { name: 'Outer wall line width', menu: 'Process > Quality > Line width', unit: 'mm' },
  seam_position: { name: 'Seam position', menu: 'Process > Quality > Seam' },
  elefant_foot_compensation: { name: 'Elephant foot compensation', menu: 'Process > Quality > Precision', unit: 'mm' },
  z_direction_outwall_speed_continuous: {
    name: 'Smoothing wall speed along Z (experimental)',
    menu: 'Process > Quality > Advanced',
    options: onOff,
  },
  wall_loops: { name: 'Wall loops', menu: 'Process > Strength > Walls' },
  top_shell_layers: { name: 'Top shell layers', menu: 'Process > Strength > Top/bottom shells' },
  bottom_shell_layers: { name: 'Bottom shell layers', menu: 'Process > Strength > Top/bottom shells' },
  sparse_infill_density: { name: 'Sparse infill density', menu: 'Process > Strength > Sparse infill' },
  sparse_infill_pattern: { name: 'Sparse infill pattern', menu: 'Process > Strength > Sparse infill' },
  outer_wall_speed: { name: 'Outer wall', menu: speed, unit: 'mm/s' },
  inner_wall_speed: { name: 'Inner wall', menu: speed, unit: 'mm/s' },
  outer_wall_acceleration: { name: 'Outer wall acceleration', menu: 'Process > Speed > Acceleration', unit: 'mm/s²' },
  enable_support: { name: 'Enable support', menu: 'Process > Support > Support', options: onOff },
  brim_type: { name: 'Brim type', menu: 'Process > Others > Bed adhension' },
  filament_flow_ratio: { name: 'Flow ratio', menu: 'Filament > Filament > Basic information' },
  nozzle_temperature_range_low: { name: 'Recommended nozzle temperature, min', menu: 'Filament > Filament > Basic information', unit: '°C' },
  nozzle_temperature_range_high: { name: 'Recommended nozzle temperature, max', menu: 'Filament > Filament > Basic information', unit: '°C' },
  nozzle_temperature_initial_layer: { name: 'Nozzle, initial layer', menu: 'Filament > Filament > Print temperature', unit: '°C' },
  nozzle_temperature: { name: 'Nozzle, other layers', menu: 'Filament > Filament > Print temperature', unit: '°C' },
  ...plate('Initial layer'),
  ...plate('Other layers'),
  filament_max_volumetric_speed: {
    name: 'Max volumetric speed',
    menu: 'Filament > Filament > Volumetric speed limitation',
    unit: 'mm³/s',
  },
  filament_retraction_length: {
    name: 'Retraction length',
    menu: 'Filament > Setting Overrides > Retraction > Length (tick the box before it)',
    unit: 'mm',
    options: { nil: "the printer's" },
  },
  chamber_temperatures: { name: 'Chamber temperature', menu: 'Filament > Filament > Print temperature', unit: '°C' },
  enable_overhang_bridge_fan: { name: 'Force cooling for overhang and bridge', menu: cooling, options: onOff },
  overhang_fan_speed: { name: 'Fan speed for overhang', menu: cooling, unit: '%' },
  slow_down_for_layer_cooling: { name: 'Slow printing down for better layer cooling', menu: cooling, options: onOff },
  slow_down_layer_time: { name: 'Max fan speed threshold, layer time', menu: cooling, unit: 's' },
  slow_down_min_speed: { name: 'Min print speed', menu: cooling, unit: 'mm/s' },
  no_slow_down_for_cooling_on_outwalls: { name: "Don't slow down outer walls", menu: cooling, options: onOff },
  cooling_slowdown_logic: {
    name: 'Cooling slowdown logic',
    menu: `${cooling} (only shown in Developer Mode)`,
    options: { uniform_cooling: 'Uniform cooling', consistent_surface: 'Consistent surface' },
  },
  fan_min_speed: { name: 'Min fan speed', menu: cooling, unit: '%' },
  fan_max_speed: { name: 'Max fan speed', menu: cooling, unit: '%' },
}

/** A stored value as Bambu Studio shows it, with its unit. */
export function shown(key: string, value: string): string {
  const setting = settings[key]
  return setting?.options?.[value] ?? (setting?.unit ? `${value} ${setting.unit}` : value)
}

const names: Record<string, string> = {
  'High Temp Plate': 'Smooth PEI Plate / High Temp Plate',
  'Supertack Plate': 'Bambu Cool Plate SuperTack',
}
/** The name Bambu Studio shows for a stored bed type. */
export const plateName = (stored: string): string => names[stored] ?? stored
