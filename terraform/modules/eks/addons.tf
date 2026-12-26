// Managed add-ons provide cluster networking, DNS, and kube-proxy before
// application controllers and workloads are installed.
resource "aws_eks_addon" "this" {
  for_each     = var.addons_config
  cluster_name = aws_eks_cluster.this.name
  addon_name   = each.value.addon_name

  addon_version = each.key == "ebs_csi_driver" ? (
    data.aws_eks_addon_version.ebs_csi_driver.version
  ) : each.value.addon_version

  resolve_conflicts_on_create = each.value.resolve_conflicts_on_create
  resolve_conflicts_on_update = each.value.resolve_conflicts_on_update
  depends_on                  = [aws_eks_node_group.this, aws_iam_role_policy_attachment.ebs_csi_driver]

  service_account_role_arn = each.key == "ebs_csi_driver" ? (
    aws_iam_role.ebs_csi_role.arn
  ) : null

  configuration_values = each.key == "vpc_cni" ? jsonencode({
    enableNetworkPolicy = "true"
  }) : null


  tags = merge(local.common_tags, {
    Name = "${local.name_prefix}-${each.value.addon_name}"
  })
}
