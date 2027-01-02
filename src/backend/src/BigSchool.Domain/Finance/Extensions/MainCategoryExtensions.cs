using BigSchool.Domain.Finance.Enums;

namespace BigSchool.Domain.Finance.Extensions;

public static class MainCategoryExtensions
{
    /// <summary>Gasto del día a día. Extras, inversión, ahorro y amortizaciones quedan fuera,
    /// aunque sí restan en la capacidad de ahorro (docs/06-import-export.md §2).</summary>
    public static bool CountsInMonthlyTotal(this MainCategory category) => category is
        MainCategory.EssentialExpenses or MainCategory.Donations
        or MainCategory.Luxuries or MainCategory.Education;
}
