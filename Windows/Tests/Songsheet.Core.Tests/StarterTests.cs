namespace Songsheet.Core.Tests;

public class StarterTests
{
    [Fact]
    public void StartersAreAllThere()
    {
        Assert.Equal(31, Starter.All.Count);
        Assert.Equal(6, Starter.On(Shelf.Whole).Count());
        Assert.Equal(13, Starter.On(Shelf.Kinds).Count());
        Assert.DoesNotContain(Starter.All, s => s.About.Length == 0 || s.Text.StartsWith("//") || s.Text.Contains('\r'));
        Assert.Equal("First Steps", Starter.All[0].Name);
        Assert.StartsWith("# Noctave 2.0", Shipped.Guide());
    }
}
