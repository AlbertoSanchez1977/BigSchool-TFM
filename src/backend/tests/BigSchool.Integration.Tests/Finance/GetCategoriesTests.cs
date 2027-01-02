using System.Net;
using System.Net.Http.Json;
using BigSchool.Domain.Finance.Enums;
using BigSchool.Integration.Tests.Fixtures;
using FluentAssertions;
using Xunit;

namespace BigSchool.Integration.Tests.Finance;

[Collection(IntegrationCollection.Name)]
public class GetCategoriesTests : TransactionEndpointTestBase
{
    public GetCategoriesTests(MySqlDatabaseFixture fixture) : base(fixture) { }

    [Fact]
    public async Task GetCategories_WithoutToken_Returns401()
        => (await Factory.CreateClient().GetAsync("/api/v1/categories"))
            .StatusCode.Should().Be(HttpStatusCode.Unauthorized);

    [Fact]
    public async Task GetCategories_ReturnsEveryMainCategory_WithExtrasAfterAmortizations()
    {
        var (userId, email) = await SeedUserAsync();
        var client = AuthenticatedClient(userId, email);

        var response = await client.GetAsync("/api/v1/categories");

        response.StatusCode.Should().Be(HttpStatusCode.OK);
        var categories = (await response.Content.ReadFromJsonAsync<ApiEnvelope<List<CategoryResponse>>>())!.Data!;
        categories.Select(c => c.IdMainCategory).Should().Equal(
            (int)MainCategory.EssentialExpenses, (int)MainCategory.Investment, (int)MainCategory.Savings,
            (int)MainCategory.Donations, (int)MainCategory.Luxuries, (int)MainCategory.Education,
            (int)MainCategory.Amortizations, (int)MainCategory.Extras, (int)MainCategory.Salary,
            (int)MainCategory.Rentals, (int)MainCategory.Dividends, (int)MainCategory.Other);

        var extras = categories.Single(c => c.IdMainCategory == (int)MainCategory.Extras);
        extras.Name.Should().Be("Extras");
        extras.SubCategories.Should().BeEmpty();
    }

    private record SubCategoryItem(int IdSubCategory, string Name, bool IsDefault);
    private record CategoryResponse(int IdMainCategory, string Name, List<SubCategoryItem> SubCategories);
}
