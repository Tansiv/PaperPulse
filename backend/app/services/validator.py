"""Financial validation rules and PDF-PDF / PDF-Excel cross-verification."""

from __future__ import annotations

from datetime import datetime
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Document
from ..schemas import (
    CrossVerifyDiscrepancy,
    CrossVerifyResponse,
    ExtractedInvoiceSchema,
    ValidationIssueSchema,
)


def validate_invoice(
    extracted: ExtractedInvoiceSchema,
    db: Session | None = None,
    current_doc_id: str | None = None,
    owner_id: str | None = None,
) -> tuple[list[ValidationIssueSchema], str, bool]:
    """
    Validate extracted invoice fields, arithmetic, and duplicates.
    Returns (issues, validation_status, needs_review).
    """
    issues: list[ValidationIssueSchema] = []
    tol = settings.AMOUNT_TOLERANCE

    # 1. Missing required fields
    required_fields = {
        "invoice_number": "Missing invoice number",
        "invoice_date": "Missing invoice date",
        "supplier_name": "Missing supplier name",
        "total": "Missing total amount",
    }
    for field, msg in required_fields.items():
        val = getattr(extracted, field)
        if val is None or (isinstance(val, str) and not val.strip()):
            issues.append(
                ValidationIssueSchema(
                    code="MISSING_FIELD",
                    # Missing extraction data requires review; it does not prove that
                    # the uploaded file or its financial values are invalid.
                    severity="warning",
                    field=field,
                    message=msg,
                )
            )

    if extracted.currency is None:
        issues.append(
            ValidationIssueSchema(
                code="MISSING_CURRENCY",
                severity="warning",
                field="currency",
                message="Currency code could not be determined",
            )
        )

    # 2. Date validity
    if extracted.invoice_date:
        try:
            datetime.strptime(extracted.invoice_date, "%Y-%m-%d")
        except ValueError:
            issues.append(
                ValidationIssueSchema(
                    code="INVALID_DATE_FORMAT",
                    severity="warning",
                    field="invoice_date",
                    message=f"Invoice date '{extracted.invoice_date}' is not normalized YYYY-MM-DD",
                    expected="YYYY-MM-DD",
                    actual=extracted.invoice_date,
                )
            )

    # 3. Negative or invalid numeric values
    for num_field in ("subtotal", "tax", "total"):
        val = getattr(extracted, num_field)
        if val is not None and val < 0:
            issues.append(
                ValidationIssueSchema(
                    code="NEGATIVE_AMOUNT",
                    severity="error",
                    field=num_field,
                    message=f"{num_field} cannot be negative ({val})",
                    expected=">= 0",
                    actual=val,
                )
            )

    # 4. Line item math consistency
    line_amounts: list[float] = []
    for idx, item in enumerate(extracted.line_items, start=1):
        if item.quantity is not None and item.quantity < 0:
            issues.append(
                ValidationIssueSchema(
                    code="NEGATIVE_LINE_QUANTITY",
                    severity="error",
                    field=f"line_items[{idx - 1}].quantity",
                    message=f"Line item {idx} has negative quantity ({item.quantity})",
                    expected=">= 0",
                    actual=item.quantity,
                )
            )
        if item.unit_price is not None and item.unit_price < 0:
            issues.append(
                ValidationIssueSchema(
                    code="NEGATIVE_LINE_PRICE",
                    severity="error",
                    field=f"line_items[{idx - 1}].unit_price",
                    message=f"Line item {idx} has negative unit price ({item.unit_price})",
                    expected=">= 0",
                    actual=item.unit_price,
                )
            )
        if (
            item.quantity is not None
            and item.unit_price is not None
            and item.amount is not None
        ):
            expected_amt = round(item.quantity * item.unit_price, 2)
            if abs(expected_amt - item.amount) > tol:
                issues.append(
                    ValidationIssueSchema(
                        code="LINE_ITEM_MATH_MISMATCH",
                        severity="error",
                        field=f"line_items[{idx - 1}].amount",
                        message=(
                            f"Line item {idx} ({item.description or 'item'}): "
                            f"{item.quantity} x {item.unit_price} = {expected_amt}, "
                            f"but found {item.amount}"
                        ),
                        expected=expected_amt,
                        actual=item.amount,
                    )
                )
        if item.amount is not None:
            line_amounts.append(item.amount)

    if line_amounts and extracted.subtotal is not None:
        line_sum = round(sum(line_amounts), 2)
        if abs(line_sum - extracted.subtotal) > tol:
            issues.append(
                ValidationIssueSchema(
                    code="SUBTOTAL_LINE_ITEMS_MISMATCH",
                    severity="error",
                    field="subtotal",
                    message=(
                        f"Sum of line items ({line_sum}) does not match subtotal ({extracted.subtotal})"
                    ),
                    expected=line_sum,
                    actual=extracted.subtotal,
                )
            )

    # 5. Subtotal + Tax = Total consistency
    if extracted.subtotal is not None and extracted.total is not None:
        tax_val = extracted.tax if extracted.tax is not None else 0.0
        expected_total = round(extracted.subtotal + tax_val, 2)
        if abs(expected_total - extracted.total) > tol:
            issues.append(
                ValidationIssueSchema(
                    code="TOTAL_MATH_MISMATCH",
                    severity="error",
                    field="total",
                    message=(
                        f"Subtotal ({extracted.subtotal}) + Tax ({tax_val}) = {expected_total}, "
                        f"but total is {extracted.total}"
                    ),
                    expected=expected_total,
                    actual=extracted.total,
                )
            )

    # 6. Duplicate invoice detection
    if db is not None and extracted.invoice_number:
        query = db.query(Document).filter(
            func.lower(Document.invoice_number) == extracted.invoice_number.strip().lower(),
            Document.status == "completed",
        )
        if owner_id is not None:
            query = query.filter(Document.owner_id == owner_id)
        if current_doc_id:
            query = query.filter(Document.id != current_doc_id)
        duplicates = query.all()
        for dup in duplicates:
            same_supplier = (
                not extracted.supplier_name
                or not dup.supplier_name
                or extracted.supplier_name.strip().lower() == dup.supplier_name.strip().lower()
            )
            if same_supplier:
                issues.append(
                    ValidationIssueSchema(
                        code="DUPLICATE_INVOICE",
                        severity="warning",
                        field="invoice_number",
                        message=(
                            f"Duplicate invoice '{extracted.invoice_number}' also found in "
                            f"document '{dup.filename}' ({dup.id[:8]})"
                        ),
                        expected="unique invoice_number",
                        actual=dup.id,
                    )
                )

    has_errors = any(i.severity == "error" for i in issues)
    has_warnings = any(i.severity == "warning" for i in issues)

    if has_errors:
        validation_status = "invalid"
        needs_review = True
    elif has_warnings:
        validation_status = "needs_review"
        needs_review = True
    else:
        validation_status = "valid"
        needs_review = False

    return issues, validation_status, needs_review


def _doc_category(file_type: str) -> str:
    ft = file_type.lower()
    if ft in {"pdf", "jpg", "jpeg", "png", "tif", "tiff"}:
        return "pdf_or_image"
    return "spreadsheet"


def cross_verify_documents(db: Session, owner_id: str | None = None) -> CrossVerifyResponse:
    """Perform PDF-PDF and PDF-Excel/CSV cross-verification across completed documents."""
    query = db.query(Document).filter(
        Document.status == "completed", Document.invoice_number.isnot(None)
    )
    if owner_id is not None:
        query = query.filter(Document.owner_id == owner_id)
    docs = (
        query
        .order_by(Document.created_at.asc())
        .all()
    )

    grouped: dict[str, list[Document]] = {}
    for doc in docs:
        key = (doc.invoice_number or "").strip().lower()
        if key:
            grouped.setdefault(key, []).append(doc)

    discrepancies: list[CrossVerifyDiscrepancy] = []
    matched_pairs = 0
    tol = settings.AMOUNT_TOLERANCE

    for inv_key, group in grouped.items():
        if len(group) < 2:
            continue

        for i in range(len(group)):
            for j in range(i + 1, len(group)):
                a, b = group[i], group[j]
                matched_pairs += 1
                cat_a, cat_b = _doc_category(a.file_type), _doc_category(b.file_type)
                if cat_a == "pdf_or_image" and cat_b == "pdf_or_image":
                    comp_type = "pdf-pdf"
                elif cat_a == "spreadsheet" and cat_b == "spreadsheet":
                    comp_type = "spreadsheet-spreadsheet"
                else:
                    comp_type = "pdf-excel"

                # Compare numeric fields
                for num_field in ("subtotal", "tax", "total"):
                    va = getattr(a, num_field)
                    vb = getattr(b, num_field)
                    if va is not None and vb is not None and abs(va - vb) > tol:
                        discrepancies.append(
                            CrossVerifyDiscrepancy(
                                invoice_number=a.invoice_number or inv_key,
                                comparison_type=comp_type,
                                doc_a_id=a.id,
                                doc_a_filename=a.filename,
                                doc_a_type=a.file_type,
                                doc_b_id=b.id,
                                doc_b_filename=b.filename,
                                doc_b_type=b.file_type,
                                field=num_field,
                                value_a=va,
                                value_b=vb,
                                severity="error",
                                message=(
                                    f"{comp_type.upper()} mismatch on {num_field} for "
                                    f"{a.invoice_number}: {a.filename}={va} vs {b.filename}={vb}"
                                ),
                            )
                        )

                # Compare text fields
                for str_field in ("supplier_name", "customer_name", "invoice_date", "currency"):
                    va = getattr(a, str_field)
                    vb = getattr(b, str_field)
                    if va and vb and str(va).strip().lower() != str(vb).strip().lower():
                        discrepancies.append(
                            CrossVerifyDiscrepancy(
                                invoice_number=a.invoice_number or inv_key,
                                comparison_type=comp_type,
                                doc_a_id=a.id,
                                doc_a_filename=a.filename,
                                doc_a_type=a.file_type,
                                doc_b_id=b.id,
                                doc_b_filename=b.filename,
                                doc_b_type=b.file_type,
                                field=str_field,
                                value_a=va,
                                value_b=vb,
                                severity="warning",
                                message=(
                                    f"{comp_type.upper()} mismatch on {str_field} for "
                                    f"{a.invoice_number}: '{va}' vs '{vb}'"
                                ),
                            )
                        )

                # Compare line_items when both documents have extracted line items
                items_a = (a.structured_data or {}).get("line_items") or []
                items_b = (b.structured_data or {}).get("line_items") or []
                if items_a and items_b:
                    if len(items_a) != len(items_b):
                        discrepancies.append(
                            CrossVerifyDiscrepancy(
                                invoice_number=a.invoice_number or inv_key,
                                comparison_type=comp_type,
                                doc_a_id=a.id,
                                doc_a_filename=a.filename,
                                doc_a_type=a.file_type,
                                doc_b_id=b.id,
                                doc_b_filename=b.filename,
                                doc_b_type=b.file_type,
                                field="line_items.count",
                                value_a=len(items_a),
                                value_b=len(items_b),
                                severity="warning",
                                message=(
                                    f"{comp_type.upper()} mismatch on line_items count for "
                                    f"{a.invoice_number}: {len(items_a)} vs {len(items_b)}"
                                ),
                            )
                        )
                    for idx, (ia, ib) in enumerate(zip(items_a, items_b)):
                        for lf in ("quantity", "unit_price", "amount"):
                            va_l = ia.get(lf)
                            vb_l = ib.get(lf)
                            if (
                                va_l is not None
                                and vb_l is not None
                                and abs(float(va_l) - float(vb_l)) > tol
                            ):
                                discrepancies.append(
                                    CrossVerifyDiscrepancy(
                                        invoice_number=a.invoice_number or inv_key,
                                        comparison_type=comp_type,
                                        doc_a_id=a.id,
                                        doc_a_filename=a.filename,
                                        doc_a_type=a.file_type,
                                        doc_b_id=b.id,
                                        doc_b_filename=b.filename,
                                        doc_b_type=b.file_type,
                                        field=f"line_items[{idx}].{lf}",
                                        value_a=va_l,
                                        value_b=vb_l,
                                        severity="error",
                                        message=(
                                            f"{comp_type.upper()} mismatch on line_items[{idx}].{lf} for "
                                            f"{a.invoice_number}: {va_l} vs {vb_l}"
                                        ),
                                    )
                                )

    return CrossVerifyResponse(
        total_invoices_checked=len(grouped),
        matched_pairs=matched_pairs,
        discrepancy_count=len(discrepancies),
        discrepancies=discrepancies,
    )
