import { describe, expect, test } from "@odoo/hoot";
import { queryAllTexts } from "@odoo/hoot-dom";
import { animationFrame } from "@odoo/hoot-mock";
import {
    contains,
    defineModels,
    fields,
    models,
    mountView,
    webModels,
} from "@web/../tests/web_test_helpers";

describe.current.tags("desktop");

const { ResCompany, ResPartner, ResUsers } = webModels;

class Foo extends models.Model {
    foo = fields.Char({ string: "Foo" });
    bar = fields.Boolean({ string: "Bar" });
    int_field = fields.Integer({ string: "Int" });
    qux = fields.Float({ string: "Qux" });
    sequence = fields.Integer({ string: "Sequence" });

    _records = [
        { id: 1, foo: "yop", bar: true, int_field: 10, qux: 0.4, sequence: 1 },
        { id: 2, foo: "blip", bar: false, int_field: 9, qux: 13, sequence: 2 },
    ];
}

defineModels([Foo, ResCompany, ResPartner, ResUsers]);

const COLUMN_ORDER_KEY = "column_order,foo,list,42,bar,foo,int_field,qux";
const ARCH = `
    <list>
        <field name="foo"/>
        <field name="bar"/>
        <field name="int_field"/>
        <field name="qux" optional="hide"/>
    </list>
`;

function getHeaders() {
    return queryAllTexts(".o_list_table thead th[data-name]");
}

function getStoredOrder(key = COLUMN_ORDER_KEY) {
    return JSON.parse(localStorage.getItem(key));
}

test(`drag a column header to reorder the columns`, async () => {
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    expect(getHeaders()).toEqual(["Foo", "Bar", "Int"]);
    expect(localStorage.getItem(COLUMN_ORDER_KEY)).toBe(null);

    await contains(`th[data-name=foo]`).dragAndDrop(`th[data-name=int_field]`);
    expect(getHeaders()).toEqual(["Bar", "Int", "Foo"]);
    // the cells follow their header
    expect(queryAllTexts(".o_data_row:first .o_data_cell")).toEqual(["", "10", "yop"]);
    // the hidden optional column keeps its place after its predecessor
    expect(getStoredOrder()).toEqual(["bar", "int_field", "foo", "qux"]);
});

test(`dragging a column header doesn't sort the list`, async () => {
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    await contains(`th[data-name=foo]`).dragAndDrop(`th[data-name=int_field]`);
    expect(`th[data-name=foo] .o_list_sortable_icon`).not.toHaveClass("fa-angle-up");
    expect(queryAllTexts(".o_data_row .o_data_cell[name=foo]")).toEqual(["yop", "blip"]);
});

test(`stored column order is applied when the view is loaded`, async () => {
    localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["int_field", "foo", "bar", "qux"]));
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    expect(getHeaders()).toEqual(["Int", "Foo", "Bar"]);
});

test(`stored column order of another view is not applied`, async () => {
    localStorage.setItem(
        "column_order,foo,list,43,bar,foo,int_field,qux",
        JSON.stringify(["int_field", "foo", "bar", "qux"])
    );
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    expect(getHeaders()).toEqual(["Foo", "Bar", "Int"]);
});

test(`a column missing from the stored order follows its arch predecessor`, async () => {
    // qux isn't in the stored order (e.g. added to the arch afterwards)
    localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["int_field", "bar", "foo", "unknown"]));
    await mountView({
        resModel: "foo",
        type: "list",
        viewId: 42,
        arch: `
            <list>
                <field name="foo"/>
                <field name="bar"/>
                <field name="int_field"/>
                <field name="qux"/>
            </list>
        `,
    });
    expect(getHeaders()).toEqual(["Int", "Qux", "Bar", "Foo"]);
});

test(`an optional column shown after a reorder takes its place`, async () => {
    localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["qux", "int_field", "foo", "bar"]));
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    expect(getHeaders()).toEqual(["Int", "Foo", "Bar"]);

    await contains(".o_optional_columns_dropdown_toggle").click();
    await contains(".o-dropdown-item input[name=qux]").click();
    expect(getHeaders()).toEqual(["Qux", "Int", "Foo", "Bar"]);
});

test(`handle and button columns are not movable`, async () => {
    localStorage.setItem(
        "column_order,foo,list,42,foo,int_field,sequence",
        JSON.stringify(["int_field", "foo"])
    );
    await mountView({
        resModel: "foo",
        type: "list",
        viewId: 42,
        arch: `
            <list>
                <field name="sequence" widget="handle"/>
                <field name="foo"/>
                <button name="action" type="object" string="Do"/>
                <field name="int_field"/>
            </list>
        `,
    });
    expect(`th[data-name=sequence]`).not.toHaveClass("o_list_column_movable");
    expect(`th[data-name=foo]`).toHaveClass("o_list_column_movable");
    // the handle stays first, the button follows foo, its predecessor in the arch
    expect(queryAllTexts(".o_data_row:first .o_data_cell")).toEqual(["", "10", "yop", "Do"]);
});

test(`reset the column order from the optional columns dropdown`, async () => {
    localStorage.setItem(COLUMN_ORDER_KEY, JSON.stringify(["int_field", "foo", "bar", "qux"]));
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    expect(getHeaders()).toEqual(["Int", "Foo", "Bar"]);

    await contains(".o_optional_columns_dropdown_toggle").click();
    await contains(".o_reset_column_order").click();
    await animationFrame();
    expect(getHeaders()).toEqual(["Foo", "Bar", "Int"]);
    expect(localStorage.getItem(COLUMN_ORDER_KEY)).toBe(null);
    expect(".o_reset_column_order").toHaveCount(0);
});

test(`the dropdown offers the reset even without optional columns`, async () => {
    const key = "column_order,foo,list,42,bar,foo";
    localStorage.setItem(key, JSON.stringify(["bar", "foo"]));
    await mountView({
        resModel: "foo",
        type: "list",
        viewId: 42,
        arch: `<list><field name="foo"/><field name="bar"/></list>`,
    });
    expect(getHeaders()).toEqual(["Bar", "Foo"]);
    await contains(".o_optional_columns_dropdown_toggle").click();
    expect(".o_reset_column_order").toHaveCount(1);
});

test(`dropping a column header back at its place stores nothing`, async () => {
    await mountView({ resModel: "foo", type: "list", viewId: 42, arch: ARCH });
    await contains(`th[data-name=bar]`).dragAndDrop(`th[data-name=bar]`);
    expect(getHeaders()).toEqual(["Foo", "Bar", "Int"]);
    expect(localStorage.getItem(COLUMN_ORDER_KEY)).toBe(null);
});

test(`a column tag can be moved like a field column`, async () => {
    await mountView({
        resModel: "foo",
        type: "list",
        viewId: 42,
        arch: `
            <list>
                <field name="foo"/>
                <column string="Details">
                    <field name="int_field"/>
                    <field name="bar"/>
                </column>
                <field name="qux"/>
            </list>
        `,
    });
    const columnHeaders = () => queryAllTexts("thead th:not(.o_list_record_selector)");
    expect(columnHeaders()).toEqual(["Foo", "Details", "Qux"]);
    expect(`thead th:contains(Details)`).toHaveClass("o_list_column_movable");

    await contains(`thead th:contains(Details)`).dragAndDrop(`th[data-name=foo]`);
    expect(columnHeaders()).toEqual(["Details", "Foo", "Qux", ""]);
    expect(getStoredOrder()).toEqual(["int_field", "foo", "qux"]);
});
