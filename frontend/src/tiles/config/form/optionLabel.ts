/** Plain words read as words; ids such as minecraft:normal stay as the file has them. */
export function optionLabel(option: string): string {
  return /^[a-z_]+$/.test(option) ? option.charAt(0).toUpperCase() + option.slice(1) : option
}
