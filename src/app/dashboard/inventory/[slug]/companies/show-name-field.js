/**
 * "Show company name on items" switch for the add / edit company forms
 * (companies.show_name_on_items). Turn it off for a placeholder company such as
 * "Sample Set" so its name isn't put on challan, quotation and PO lines.
 * The hidden field tells the action this form has the switch.
 */
export default function ShowNameField({ defaultChecked = true, productType }) {
  return (
    <div>
      <input type="hidden" name="show_name_field" value="1" />
      <label className="flex items-start gap-3 min-h-[44px] cursor-pointer">
        <input
          type="checkbox"
          name="show_name_on_items"
          defaultChecked={defaultChecked}
          className="mt-0.5 h-5 w-5 shrink-0 rounded accent-brand"
        />
        <span>
          <span className="block text-sm font-medium text-neutral-900 dark:text-neutral-100">Show company name on items</span>
          <span className="block text-sm text-neutral-500 dark:text-neutral-400 mt-0.5">
            Untick for a placeholder name like &quot;Sample Set&quot;. Challans, quotations and POs will then show only
            {productType ? ` “${productType} …”` : ' the item'}, without the company name. Lines already saved don&apos;t change.
          </span>
        </span>
      </label>
    </div>
  )
}
