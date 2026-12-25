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
          className="mt-0.5 h-6 w-6 shrink-0 rounded accent-brand"
        />
        <span>
          <span className="block text-[17px] font-semibold">Show company name on items</span>
          <span className="block muted text-[15px] mt-0.5">
            Untick for a placeholder name like &quot;Sample Set&quot;. Challans, quotations and purchase orders then show only
            {productType ? ` “${productType} …”` : ' the item'}, without the company name. Lines already saved stay as they are.
          </span>
        </span>
      </label>
    </div>
  )
}
