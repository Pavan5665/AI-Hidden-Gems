from pathlib import Path
p=Path("app.py")
s=p.read_text(encoding="utf-8")
old="""        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )"""
new="""        if "Budget" in column:
            df[column] = (
                df[column]
                .astype(str)
                .str.replace("₹", "", regex=False)
                .str.replace(",", "", regex=False)
                .str.strip()
            )

        df[column] = pd.to_numeric(
            df[column],
            errors="coerce"
        )"""
if old not in s:
    print("TARGET NOT FOUND")
else:
    p.write_text(s.replace(old,new,1),encoding="utf-8")
    print("BUDGET FIX APPLIED")