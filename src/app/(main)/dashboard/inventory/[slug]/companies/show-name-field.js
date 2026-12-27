import ToggleCard from '../../toggle-card'

/**
 * "Show company name on items" switch for the add / edit company forms
 * (companies.show_name_on_items). Turn it off for a placeholder company such as
 * "Sample Set" so its name isn't put on challan, quotation and PO lines.
 * The hidden field tells the action this form has the switch.
 */
export default function ShowNameField({ defaultChecked = true }) {
  return (
    <div>
      <input type="hidden" name="show_name_field" value="1" />
      <ToggleCard title="Show company name on items" name="show_name_on_items" defaultChecked={defaultChecked} />
      <p className="muted text-[15px] max-md:text-[13px] mt-2">
        Turn off for a placeholder name like &quot;Sample Set&quot;. New challans, quotations and purchase orders then
        leave the company name out. Lines already saved stay as they are.
      </p>
    </div>
  )
}
