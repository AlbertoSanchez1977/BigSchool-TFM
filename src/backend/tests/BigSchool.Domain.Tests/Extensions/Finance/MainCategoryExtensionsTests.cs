using BigSchool.Domain.Finance.Enums;
using BigSchool.Domain.Finance.Extensions;
using FluentAssertions;
using Xunit;

namespace BigSchool.Domain.Tests.Extensions.Finance;

public class MainCategoryExtensionsTests
{
    private static readonly MainCategory[] InMonthlyTotal =
    {
        MainCategory.EssentialExpenses, MainCategory.Donations, MainCategory.Luxuries, MainCategory.Education
    };

    private static readonly MainCategory[] OutOfMonthlyTotal =
    {
        MainCategory.Investment, MainCategory.Savings, MainCategory.Amortizations, MainCategory.Extras,
        MainCategory.Salary, MainCategory.Rentals, MainCategory.Dividends, MainCategory.Other
    };

    [Fact]
    public void CountsInMonthlyTotal_DailyExpenses_ReturnsTrue()
        => InMonthlyTotal.Should().OnlyContain(c => c.CountsInMonthlyTotal());

    [Fact]
    public void CountsInMonthlyTotal_ExtrasAndTheRest_ReturnsFalse()
        => OutOfMonthlyTotal.Should().OnlyContain(c => !c.CountsInMonthlyTotal());

    // Si se añade una categoría al enum, este test obliga a decidir si suma en el total mensual.
    [Fact]
    public void EveryCategory_IsClassifiedInThisTest()
        => InMonthlyTotal.Concat(OutOfMonthlyTotal).Should().BeEquivalentTo(Enum.GetValues<MainCategory>());

    [Fact]
    public void Extras_IsPersistedAsEight()
        => ((int)MainCategory.Extras).Should().Be(8);
}
