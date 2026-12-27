// Looks the challan screens share.

// Buttons that sit two to a row
export const gridBtn = 'btn btn-secondary h-auto min-h-[50px] max-md:min-h-[44px] px-2.5 py-1 whitespace-normal text-center leading-tight'
// Two to a row; an odd last one takes the whole row
export const btnGrid = 'flex flex-wrap gap-2.5 [&>*]:flex-[1_1_calc(50%-5px)]'
// Pale brand colour: the second choice on a screen
export const softBtn = 'btn btn-soft'
export const softDangerBtn = 'btn btn-danger'

// Dialog that fills the screen on a phone and is a normal popup on a computer
export const fullPanel = 'fixed inset-0 overflow-y-auto bg-neutral-50 dark:bg-[#131315] text-neutral-950 dark:text-neutral-50 px-5 max-md:px-4 pt-[max(1.5rem,env(safe-area-inset-top))] max-md:pt-[calc(8px+env(safe-area-inset-top))] pb-36 md:static md:w-full md:max-w-md md:max-h-[90dvh] md:p-6 md:rounded-[20px] md:border md:border-neutral-200 md:bg-white md:dark:border-neutral-800 md:dark:bg-neutral-900'
